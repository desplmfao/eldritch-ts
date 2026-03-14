'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/expressions/expression/optional_chaining.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype, Opcodes } from '@eldritch-engine/type-utils/montenegro/wasm';

import { emit_default_value } from '@self/analyzer/utilities';
import { find_property_recursive, find_accessor_recursive } from '@self/analyzer/handlers/expressions/expression/member';

import { MemberNotFoundError } from '@self/diagnostics/errors/resolution';
import { UnsupportedFeatureError } from '@self/diagnostics/errors/syntax';

export function handle_optional_chaining_expression(
   visitor: IMontenegroVisitor,
   //
   node: swc.OptionalChainingExpression
): void {
   const result_type = visitor.z_$resolve_expression_type(node);

   visitor.ctx.emitter.emit_op(Opcodes.block, result_type);
   visitor.ctx.push_control_frame('transparent', false);
   visitor.ctx.emitter.emit_op(Opcodes.block, 0x40);
   visitor.ctx.push_control_frame('breakable', false);

   const accesses: (swc.MemberExpression | swc.CallExpression)[] = [];
   let curr: swc.Expression = node.base;

   while (
      curr.type === 'MemberExpression'
      || curr.type === 'CallExpression'
   ) {
      accesses.unshift(curr);

      curr = curr.type === 'MemberExpression' ? curr.object : curr.callee as swc.Expression;
   }

   let current_ts_type = visitor.z_$resolve_expression_ts_type(curr);

   visitor.visitExpression(curr);
   visitor.ctx.type_stack.pop();

   for (let i = 0; i < accesses.length; i++) {
      const access = accesses[i]!;
      const temp_ptr_idx = visitor.ctx.local_index_counter++;

      visitor.ctx.emitter.add_local(Valtype.i32);

      visitor.ctx.emitter.emit_op(Opcodes.local_tee, temp_ptr_idx);
      visitor.ctx.emitter.emit_op(Opcodes.i32_eqz);
      visitor.ctx.emitter.emit_op(Opcodes.br_if, 0);
      visitor.ctx.emitter.emit_op(Opcodes.local_get, temp_ptr_idx);

      if (access.type === 'MemberExpression') {
         const resolved = visitor.ctx.resolver.resolve(current_ts_type, false, undefined, visitor.ctx.file_path);

         let property_name = '';

         if (access.property.type === 'Identifier') {
            property_name = access.property.value;
         } else if (access.property.type === 'PrivateName') {
            property_name = visitor.z_$get_private_name(access.property);
         }

         const accessor = find_accessor_recursive(visitor, resolved.canonical_string, property_name, visitor.ctx.file_path, resolved.source_path);

         if (accessor) {
            const sig_name = `${accessor.class_name}_get_${property_name}`;
            const sig = visitor.ctx.function_registry.get(sig_name);

            if (sig) {
               visitor.ctx.emitter.emit_op(Opcodes.call, sig.index);
               current_ts_type = accessor.meta.return_type ?? 'any';

               continue;
            }
         }

         const layout = find_property_recursive(visitor, resolved.canonical_string, property_name, visitor.ctx.file_path, resolved.source_path);

         if (layout) {
            const prop_wasm_type = visitor.ctx.resolve_wasm_type(layout.type, access);

            if (prop_wasm_type != null) {
               if (
                  layout.binary_info.is_union
                  && layout.is_optional
                  && layout.binary_info.variants?.length === 1
               ) {
                  const base_temp_idx = visitor.ctx.local_index_counter++;

                  visitor.ctx.emitter.add_local(Valtype.i32);
                  visitor.ctx.emitter.emit_op(Opcodes.local_set, base_temp_idx);
                  visitor.ctx.emitter.emit_op(Opcodes.local_get, base_temp_idx);
                  visitor.ctx.emitter.emit_op(Opcodes.i32_load8_u, 0, layout.offset);
                  visitor.ctx.emitter.emit_op(Opcodes.if, prop_wasm_type);

                  const variant_info = layout.binary_info.variants[0]!.binary_info;
                  const data_offset_in_struct = (1 + (variant_info.alignment - 1)) & ~(variant_info.alignment - 1);
                  const total_offset = layout.offset + data_offset_in_struct;

                  visitor.ctx.emitter.emit_op(Opcodes.local_get, base_temp_idx);
                  visitor.ctx.emitter.emit_load_n(prop_wasm_type, variant_info.size, Math.log2(variant_info.alignment), total_offset, false);
                  visitor.ctx.emitter.emit_op(Opcodes.else);

                  emit_default_value(visitor, prop_wasm_type);

                  visitor.ctx.emitter.emit_op(Opcodes.end);
               } else if (layout.binary_info.is_nested_struct) {
                  if (layout.offset > 0) {
                     visitor.ctx.emitter.emit_const(layout.offset, Valtype.i32);
                     visitor.ctx.emitter.emit_op(Opcodes.i32_add);
                  }
               } else {
                  let signed = !(['u8', 'u16', 'u32', 'u64', 'bool', 'boolean'].includes(layout.type));

                  visitor.ctx.emitter.emit_load_n(prop_wasm_type, layout.binary_info.size, Math.log2(layout.alignment), layout.offset, signed);
               }

               current_ts_type = layout.type;

               continue;
            }
         }

         visitor.ctx.raise(new MemberNotFoundError(visitor.ctx, access.span, property_name, resolved.canonical_string));
      } else {
         visitor.ctx.raise(new UnsupportedFeatureError(visitor.ctx, (access as any).span, 'method calls in optional chains'));
      }
   }

   visitor.ctx.emitter.emit_op(Opcodes.br, 1);
   visitor.ctx.pop_control_frame();
   visitor.ctx.emitter.emit_op(Opcodes.end);

   emit_default_value(visitor, result_type);

   visitor.ctx.pop_control_frame();
   visitor.ctx.emitter.emit_op(Opcodes.end);
   visitor.ctx.type_stack.push(result_type);
}