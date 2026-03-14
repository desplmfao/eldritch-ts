'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/expressions/expression/new.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype, Opcodes } from '@eldritch-engine/type-utils/montenegro/wasm';

import { get_callee_name } from '@self/analyzer/utilities';
import { emit_arguments } from '@self/analyzer/handlers/expressions/expression/call';

import { UnsupportedFeatureError } from '@self/diagnostics/errors/syntax';
import { MissingConstructorError } from '@self/diagnostics/errors/resolution';

export function handle_new_expression(
   visitor: IMontenegroVisitor,
   //
   node: swc.NewExpression
): void {
   visitor.ctx.spill_all();

   const callee_name = get_callee_name(node.callee);
   const ctor_ts_type = visitor.z_$resolve_new_expression_ts_type(node);

   if (
      ctor_ts_type.includes('<')
      && ctor_ts_type.endsWith('>')
   ) {
      const open_idx = ctor_ts_type.indexOf('<');

      const base_name = ctor_ts_type.substring(0, open_idx).trim();

      const args_str = ctor_ts_type.substring(open_idx + 1, ctor_ts_type.length - 1);
      const args = visitor.ctx.z_$split_type_args(args_str);

      if (visitor.ctx.class_templates.has(base_name)) {
         const specialized_name = visitor.ctx.ensure_class_specialization(base_name, args);

         const factory_name = `${specialized_name}_factory`;
         const factory_sig = visitor.ctx.function_registry.get(factory_name);

         if (factory_sig) {
            emit_arguments(visitor, node.arguments ?? [], factory_sig.params);

            visitor.ctx.emitter.emit_op(Opcodes.call, factory_sig.index);
            visitor.ctx.type_stack.push(Valtype.i32);

            return;
         }
      }
   }

   if (
      callee_name
      && !visitor.ctx.current_scope.symbols.has(callee_name)
   ) {
      let lookup_name = callee_name;
      let context_path = visitor.ctx.file_path;

      if (visitor.ctx.type_alias_map.has(callee_name)) {
         const entry = visitor.ctx.type_alias_map.get(callee_name)!;

         lookup_name = entry.original_name;
         context_path = entry.file_path;
      }

      const resolved_type = visitor.ctx.resolver.resolve(lookup_name, false, undefined, context_path);
      const schema = visitor.ctx.registry.get_schema_layout(resolved_type.canonical_string, undefined, context_path);

      if (schema) {
         const factory_name = `${callee_name}_factory`;
         const factory_sig = visitor.ctx.function_registry.get(factory_name);

         if (factory_sig) {
            emit_arguments(visitor, node.arguments ?? [], factory_sig.params);

            visitor.ctx.emitter.emit_op(Opcodes.call, factory_sig.index);
            visitor.ctx.type_stack.push(Valtype.i32);

            return;
         }
      }
   }

   if (
      ctor_ts_type.startsWith('new')
      && ctor_ts_type.includes('=>')
   ) {
      const sig_parts = visitor.z_$parse_function_signature(ctor_ts_type);
      const type_idx = visitor.ctx.register_signature(sig_parts.params, Valtype.i32);

      emit_arguments(visitor, node.arguments ?? [], sig_parts.params);

      visitor.visitExpression(node.callee);
      visitor.ctx.type_stack.pop();

      visitor.ctx.emitter.emit_op(Opcodes.call_indirect, type_idx, 0);
      visitor.ctx.type_stack.push(Valtype.i32);

      return;
   }

   if (callee_name) {
      const class_meta = visitor.ctx.registry.get_class_metadata(callee_name, undefined, visitor.ctx.file_path);

      if (class_meta) {
         visitor.ctx.raise(new MissingConstructorError(visitor.ctx, (node.callee as swc.MemberExpression).span, callee_name));
         visitor.ctx.type_stack.push(Valtype.i32);

         return;
      }
   }

   visitor.ctx.raise(new UnsupportedFeatureError(visitor.ctx, node.span, `new expression target '${ctor_ts_type}'`));
   visitor.ctx.type_stack.push(Valtype.i32);
}