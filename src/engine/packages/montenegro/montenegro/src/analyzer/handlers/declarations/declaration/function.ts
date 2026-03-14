'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/declarations/declaration/function.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype, Opcodes } from '@eldritch-engine/type-utils/montenegro/wasm';

import { normalize_path } from '@eldritch-engine/utils/misc';

import { ProtectedNameViolationError, ShadowingProtectedGlobalError } from '@self/diagnostics/errors/access';
import { SignatureResolutionFailedError } from '@self/diagnostics/errors/resolution';

export function get_function_metadata(
   visitor: IMontenegroVisitor,
   //
   node: swc.FunctionDeclaration | swc.ClassMethod | swc.Constructor | swc.PrivateMethod
): {
   is_wasm_export: boolean;
   force_inline: boolean;
   is_cold: boolean;
   export_name?: string;
} {
   let is_wasm_export = false;
   let force_inline = false;
   let is_cold = false;
   let export_name: string | undefined;

   const decorators = (
      node.type === 'ClassMethod'
      || node.type === 'PrivateMethod'
   )
      ? node.function.decorators
      : node.type === 'FunctionDeclaration'
         ? node.decorators
         : [];

   const identifier = (
      node.type === 'FunctionDeclaration'
   )
      ? node.identifier.value
      : (
         node.type === 'ClassMethod'
         && node.key.type === 'Identifier'
      )
         ? node.key.value
         : (node.type === 'Constructor')
            ? 'constructor'
            : undefined;

   if (
      identifier
      && !decorators
   ) {
      const alias = visitor.ctx.type_alias_map.get(identifier);

      if (alias) {
         const func_meta = visitor.ctx.registry.functions.get(normalize_path(alias.file_path))?.get(alias.original_name);

         if (func_meta) {
            force_inline = !!func_meta.force_inline;
         } else {
            const class_name = visitor.ctx.active_class_context;

            if (class_name) {
               const class_alias = visitor.ctx.type_alias_map.get(class_name);
               const lookup_path = class_alias ? class_alias.file_path : visitor.ctx.file_path;
               const lookup_name = class_alias ? class_alias.original_name : class_name;

               const class_meta = visitor.ctx.registry.get_class_metadata(lookup_name, undefined, lookup_path);

               if (class_meta) {
                  const member_key = node.type === 'Constructor'
                     ? 'constructor'
                     : `method::${identifier.replace(`${class_name}_`, '')}`;

                  const member_meta = class_meta.members.get(member_key);

                  if (member_meta) {
                     force_inline = !!member_meta.force_inline;
                  }
               }
            }
         }
      }
   }

   if (decorators) {
      const import_map = visitor.ctx.registry.import_maps.get(normalize_path(visitor.ctx.file_path));

      for (const dec of decorators) {
         let dec_name: string | undefined;

         switch (dec.expression.type) {
            case 'CallExpression': {
               if (dec.expression.callee.type === 'Identifier') {
                  dec_name = dec.expression.callee.value;
               }

               break;
            }

            case 'Identifier': {
               dec_name = dec.expression.value;

               break;
            }
         }

         if (!dec_name) {
            continue;
         }

         const import_info = import_map?.get(dec_name);

         const original_name = import_info
            ? (import_info.named_imports.find((n) => n.local_name === dec_name)?.original_name ?? dec_name)
            : dec_name;

         switch (original_name) {
            case 'WasmExport': {
               is_wasm_export = true;

               if (
                  dec.expression.type === 'CallExpression'
                  && dec.expression.arguments.length > 0
                  && dec.expression.arguments[0]?.expression.type === 'StringLiteral'
               ) {
                  export_name = dec.expression.arguments[0].expression.value;
               }

               break;
            }

            case 'Inline': {
               force_inline = true;

               break;
            }

            case 'Cold': {
               is_cold = true;

               break;
            }
         }
      }
   }

   return {
      is_wasm_export,
      force_inline,
      is_cold,
      export_name
   };
}

export function handle_function_declaration(
   visitor: IMontenegroVisitor,
   //
   node: swc.FunctionDeclaration
): swc.FunctionDeclaration {
   const name = node.identifier.value;

   if (visitor.ctx.is_protected(name)) {
      visitor.ctx.raise(new ProtectedNameViolationError(visitor.ctx, node.identifier.span, name));

      return node;
   }

   const meta = get_function_metadata(visitor, node);

   if (visitor.ctx.is_discovery_pass) {
      try {
         if (
            node.typeParameters
            && node.typeParameters.parameters.length > 0
         ) {
            const sig = visitor.ctx.register_local(name, [], Valtype.i32);

            sig.is_template = true;
            sig.type_params = node.typeParameters;
            sig.generic_ast = node;

            return node;
         }

         const params = node.params
            .map((p) => {
               let type_ann: swc.TsType | undefined;

               if (p.pat.type === 'Identifier') {
                  // @ts-expect-error
                  type_ann = p.pat.typeAnnotation?.typeAnnotation;
               } else if (p.pat.type === 'AssignmentPattern') {
                  if (p.pat.left.type === 'Identifier') {
                     // @ts-expect-error
                     type_ann = p.pat.left.typeAnnotation?.typeAnnotation;
                  }
               }

               const ts_type = visitor.z_$unwrap_type(type_ann, p.span);
               const context_node = (type_ann ?? p.pat) as swc.Node;

               return visitor.ctx.resolve_wasm_type(ts_type, context_node) ?? Valtype.i32;
            });

         let return_type: Valtype | undefined;

         if (node.returnType) {
            const ts_ret = visitor.z_$unwrap_type(node.returnType.typeAnnotation, node.returnType.span);

            return_type = visitor.ctx.resolve_wasm_type(ts_ret, node.returnType) as Valtype;
         }

         const sig = visitor.ctx.register_local(name, params, return_type);

         sig.force_inline = meta.force_inline;
      } catch (e) {
         visitor.ctx.raise(new SignatureResolutionFailedError(visitor.ctx, node.span, name, e instanceof Error ? e.message : String(e)));
         visitor.ctx.register_local(name, [], Valtype.i32);
      }

      return node;
   }

   const sig = visitor.ctx.function_registry.get(name);

   if (!sig) {
      return node;
   }

   if (
      sig.is_template
      && !sig.type_parameter_mapping
   ) {
      return node;
   }

   visitor.ctx.reset_scope();

   visitor.ctx.emitter.start_function(name, sig.type_index, sig.params, sig.return_type, sig.force_inline, meta.is_cold);

   if (meta.is_wasm_export) {
      visitor.ctx.emitter.add_export(meta.export_name ?? name, 'func', sig.index);
   }

   const default_value_nodes: {
      index: number;
      type: Valtype;
      value: swc.Expression;
   }[] = [];

   for (let i = 0; i < node.params.length; i++) {
      let p_name = 'unknown';
      let type_ann: swc.TsType | undefined;

      const param_node = node.params[i]!.pat;

      if (param_node.type === 'Identifier') {
         p_name = param_node.value;

         // @ts-expect-error
         type_ann = param_node.typeAnnotation?.typeAnnotation;
      } else if (param_node.type === 'AssignmentPattern') {
         if (param_node.left.type === 'Identifier') {
            p_name = param_node.left.value;

            // @ts-expect-error
            type_ann = param_node.left.typeAnnotation?.typeAnnotation;

            default_value_nodes.push({
               index: i,
               type: sig.params[i] ?? Valtype.i32,
               value: param_node.right
            });
         }
      }

      if (visitor.ctx.is_protected(p_name)) {
         visitor.ctx.raise(new ShadowingProtectedGlobalError(visitor.ctx, node.params[i]!.span, p_name));

         continue;
      }

      const ts_type = visitor.z_$unwrap_type(type_ann, node.params[i]!.span);
      const param_idx = visitor.ctx.local_index_counter++;

      visitor.ctx.current_scope.symbols.set(
         p_name,
         {
            name: p_name,
            wasm_type: sig.params[i] ?? Valtype.i32,
            ts_type: ts_type,
            index: param_idx,
            is_virtual: false
         }
      );
   }

   visitor.ctx.local_index_counter = sig.params.length;

   for (const def of default_value_nodes) {
      visitor.ctx.emitter.emit_op(Opcodes.local_get, def.index);
      visitor.ctx.emitter.emit_op(Opcodes.i32_eqz);
      visitor.ctx.emitter.emit_op(Opcodes.if, 0x40);

      visitor.visitExpressionHinted(def.value, def.type);
      visitor.ctx.type_stack.pop();

      visitor.ctx.emitter.emit_op(Opcodes.local_set, def.index);
      visitor.ctx.emitter.emit_op(Opcodes.end);
   }

   if (node.body) {
      visitor.visitBlockStatement(node.body);
   }

   if (visitor.ctx.emitter.current_function) {
      visitor.ctx.optimizer.run_function_optimizations(visitor.ctx.emitter.current_function);
   }

   return node;
}