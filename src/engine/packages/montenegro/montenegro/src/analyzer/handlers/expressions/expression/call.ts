'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/expressions/expression/call.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype, is_funcref_type, Opcodes, unpack_typed_ref } from '@eldritch-engine/type-utils/montenegro/wasm';
import type { FunctionSignature } from '@eldritch-engine/type-utils/montenegro/context';
import type { FunctionBody } from '@eldritch-engine/type-utils/montenegro/emitter';

import { get_callee_name, emit_widening, emit_default_value } from '@self/analyzer/utilities';

import { handle_wasm_intrinsic } from '@self/analyzer/handlers/intrinsics/index';
import { handle_super_call } from '@self/analyzer/handlers/expressions/expression/super';

import { GenericSpecializationFailedError, MissingGenericArgumentError } from '@self/diagnostics/errors/types';
import { UnsupportedFeatureError } from '@self/diagnostics/errors/syntax';
import { ResolutionFailedError } from '@self/diagnostics/errors/resolution';

export function emit_arguments(
   visitor: IMontenegroVisitor,
   //
   args: swc.ExprOrSpread[],
   //
   param_types: Valtype[]
): void {
   for (let i = 0; i < param_types.length; i++) {
      const param_type = param_types[i] ?? Valtype.i32;

      if (i < args.length) {
         const arg = args[i]!;

         visitor.visitExpressionHinted(arg.expression, param_type);

         const arg_type = visitor.ctx.type_stack.pop();

         if (
            arg_type != null
            && arg_type !== param_type
         ) {
            emit_widening(visitor, arg_type, param_type, arg.expression);
         }
      } else {
         emit_default_value(visitor, param_type);
      }
   }
}

export function handle_function_monomorphization(
   visitor: IMontenegroVisitor,
   //
   template_sig: FunctionSignature,
   //
   node: swc.CallExpression
): FunctionSignature | undefined {
   const mapping = new Map<string, string>();
   const type_params = template_sig.type_params!.parameters;

   if (
      node.typeArguments
      && node.typeArguments.params.length > 0
   ) {
      for (let i = 0; i < type_params.length; i++) {
         const param = type_params[i]!;
         const arg = node.typeArguments.params[i];

         if (arg) {
            mapping.set(param.name.value, visitor.z_$unwrap_type(arg));
         }
      }
   }

   for (let i = 0; i < type_params.length; i++) {
      const p_name = type_params[i]!.name.value;

      if (mapping.has(p_name)) {
         continue;
      }

      const param_idx = (template_sig.generic_ast as swc.FunctionDeclaration).params
         .findIndex((p) => {
            // @ts-expect-error
            const type_node = p.pat.typeAnnotation?.typeAnnotation;

            return type_node?.type === 'TsTypeReference'
               && type_node.typeName.value === p_name;
         });

      if (
         param_idx !== -1
         && node.arguments[param_idx]
      ) {
         const concrete_ts = visitor.z_$resolve_expression_ts_type(node.arguments[param_idx]!.expression);

         if (concrete_ts.startsWith('unknown_')) {
            visitor.ctx.raise(new GenericSpecializationFailedError(visitor.ctx, (node.arguments[param_idx]!.expression as swc.MemberExpression).span, 'type in passthrough is unknown or untyped', p_name));

            mapping.set(p_name, 'i32');
         } else {
            mapping.set(p_name, concrete_ts);
         }
      } else if (type_params[i]!.default) {
         mapping.set(p_name, visitor.z_$unwrap_type(type_params[i]!.default));
      } else {
         visitor.ctx.raise(new MissingGenericArgumentError(visitor.ctx, node.span, p_name));

         mapping.set(p_name, 'i32');
      }
   }

   const type_suffix = Array.from(mapping.values()).map(t => t.replace(/[^a-zA-Z0-9]/g, '_')).join('_');
   const spec_name = `${template_sig.name}_spec_${type_suffix}`;

   if (visitor.ctx.function_registry.has(spec_name)) {
      return visitor.ctx.function_registry.get(spec_name)!;
   }

   const original_current_function = visitor.ctx.emitter.current_function;
   const original_scope = visitor.ctx.current_scope;
   const original_type_stack = [...visitor.ctx.type_stack];
   const original_control_stack = [...visitor.ctx.control_stack];
   const original_virtual_stack = [...visitor.ctx.virtual_stack];
   const original_local_index = visitor.ctx.local_index_counter;

   const prev_mapping = template_sig.type_parameter_mapping;
   template_sig.type_parameter_mapping = mapping;

   try {
      visitor.ctx.emitter.current_function = {
         name: template_sig.name
      } as FunctionBody;

      const generic_func = template_sig.generic_ast as swc.FunctionDeclaration;
      const spec_params: Valtype[] = [];

      for (let i = 0; i < generic_func.params.length; i++) {
         const p = generic_func.params[i]!;

         // @ts-expect-error
         const ts_type = visitor.z_$unwrap_type(p.pat.typeAnnotation?.typeAnnotation);

         const arg = node.arguments[i];
         const context_node = arg ? arg.expression : node;

         spec_params.push(visitor.ctx.resolve_wasm_type(ts_type, context_node) ?? Valtype.i32);
      }

      let spec_return: Valtype | undefined;

      if (generic_func.returnType) {
         const ts_ret = visitor.z_$unwrap_type(generic_func.returnType.typeAnnotation);

         spec_return = visitor.ctx.resolve_wasm_type(ts_ret, node);
      }

      const spec_sig = visitor.ctx.register_local(spec_name, spec_params, spec_return);

      spec_sig.type_parameter_mapping = mapping;
      spec_sig.index = visitor.ctx.import_count + visitor.ctx.emitter.functions.length + visitor.ctx.pending_specializations.length;

      if (generic_func.type === 'FunctionDeclaration') {
         const cloned = structuredClone(generic_func);

         cloned.identifier.value = spec_name;

         visitor.ctx.pending_specializations.push({
            node: cloned,
            file_path: visitor.ctx.file_path
         });
      }

      return spec_sig;
   } finally {
      template_sig.type_parameter_mapping = prev_mapping;

      visitor.ctx.emitter.current_function = original_current_function;
      visitor.ctx.current_scope = original_scope;
      visitor.ctx.type_stack = original_type_stack;
      visitor.ctx.control_stack = original_control_stack;
      visitor.ctx.virtual_stack = original_virtual_stack;
      visitor.ctx.local_index_counter = original_local_index;
   }
}

export function handle_call_expression(
   visitor: IMontenegroVisitor,
   //
   node: swc.CallExpression,
   //
   is_tail_call: boolean = false
): boolean {
   // TODO: add macros instead of hardcoding callee logic
   const callee_name = get_callee_name(node.callee);

   if (callee_name === 'assume') {
      const arg = node.arguments[0]?.expression;

      if (arg) {
         visitor.visitExpression(arg);

         const type = visitor.ctx.type_stack.pop();

         if (type != null) {
            visitor.ctx.emitter.emit_op_ext(Opcodes.drop, [], { kind: 'opt_hint', value: 'assume_true' });
         }
      }

      return true;
   }

   if (
      callee_name === 'likely'
      || callee_name === 'unlikely'
   ) {
      const arg = node.arguments[0]?.expression;

      if (arg) {
         visitor.visitExpression(arg);

         const type = visitor.ctx.type_stack[visitor.ctx.type_stack.length - 1];

         if (type != null) {
            visitor.ctx.emitter.emit_op_ext(Opcodes.nop, [], { kind: 'opt_hint', value: callee_name });
         }
      }

      return true;
   }

   visitor.ctx.spill_all();

   if (node.callee.type === 'Super') {
      handle_super_call(visitor, node);

      return true;
   }

   if (callee_name?.startsWith('__wasm_')) {
      if (handle_wasm_intrinsic(visitor, node, callee_name)) {
         return true;
      }
   }

   if (node.callee.type === 'Identifier') {
      try {
         const local_sym = visitor.ctx.resolve_local_symbol(node.callee.value);
         const unpacked = unpack_typed_ref(local_sym.wasm_type);

         if (
            unpacked
            || is_funcref_type(local_sym.wasm_type)
         ) {
            const signature_parts = visitor.z_$parse_function_signature(local_sym.ts_type);
            const type_idx = unpacked ? unpacked.index : visitor.ctx.register_signature(signature_parts.params, signature_parts.return_type);

            emit_arguments(visitor, node.arguments, signature_parts.params);

            visitor.ctx.emitter.emit_op(Opcodes.local_get, local_sym.index);

            if (is_tail_call) {
               visitor.ctx.emitter.emit_op(Opcodes.return_call_ref, type_idx);
            } else {
               visitor.ctx.emitter.emit_op(Opcodes.call_ref, type_idx);

               if (signature_parts.return_type != null) {
                  visitor.ctx.type_stack.push(signature_parts.return_type);
               }
            }

            return true;
         }
      } catch (e) {
         // fallthrough
      }
   }

   if (node.callee.type === 'MemberExpression') {
      const obj = node.callee.object;
      const prop = node.callee.property;

      if (prop.type === 'Identifier') {
         const obj_type_name = visitor.z_$resolve_expression_ts_type(obj);

         const method_name = prop.value;
         const mangled_func_name = `${obj_type_name}_${method_name}`;
         const sig = visitor.ctx.function_registry.get(mangled_func_name);

         if (sig) {
            visitor.visitExpressionHinted(obj, Valtype.i32);
            visitor.ctx.type_stack.pop();

            const param_types = sig.params.slice(1);
            emit_arguments(visitor, node.arguments, param_types);

            if (is_tail_call) {
               visitor.ctx.emitter.emit_op(Opcodes.return_call, sig.index);
            } else {
               visitor.ctx.emitter.emit_op(Opcodes.call, sig.index);

               if (sig.return_type) {
                  visitor.ctx.type_stack.push(sig.return_type);
               }
            }

            return true;
         }
      }
   }

   for (const middleware of visitor.ctx.middlewares) {
      if (
         middleware.on_call_expression
         && middleware.on_call_expression(visitor.ctx, node)
      ) {
         return true;
      }
   }

   if (!callee_name) {
      visitor.ctx.raise(new UnsupportedFeatureError(visitor.ctx, node.span, 'call expression'));
      visitor.ctx.type_stack.push(Valtype.i32);

      return false;
   }

   for (const middleware of visitor.ctx.middlewares) {
      if (
         middleware.on_emit_call
         && middleware.on_emit_call(visitor.ctx, callee_name, node.arguments)
      ) {
         return true;
      }
   }

   let sig = visitor.ctx.function_registry.get(callee_name);

   if (sig?.is_template) {
      sig = handle_function_monomorphization(visitor, sig, node);
   }

   if (!sig) {
      visitor.ctx.raise(new ResolutionFailedError(visitor.ctx, node.span, callee_name));
      visitor.ctx.type_stack.push(Valtype.i32);

      return false;
   }

   emit_arguments(visitor, node.arguments, sig.params);

   if (is_tail_call) {
      visitor.ctx.emitter.emit_op(Opcodes.return_call, sig.index);
   } else {
      visitor.ctx.emitter.emit_op(Opcodes.call, sig.index);

      if (sig.return_type) {
         visitor.ctx.type_stack.push(sig.return_type);
      }
   }

   return true;
}