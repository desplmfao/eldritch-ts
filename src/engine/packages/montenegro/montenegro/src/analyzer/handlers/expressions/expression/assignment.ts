'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/expressions/expression/assignment.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype, Opcodes } from '@eldritch-engine/type-utils/montenegro/wasm';
import { WriteContext, type GlobalSymbol } from '@eldritch-engine/type-utils/montenegro/context';
import type { LocalSymbol } from '@eldritch-engine/type-utils/montenegro/symbols';

import { normalize_path } from '@eldritch-engine/utils/misc';

import { emit_widening, emit_truthy_check } from '@self/analyzer/utilities';

import { emit_binary_op } from '@self/analyzer/handlers/expressions/utilities';

import { find_property_recursive, find_accessor_recursive, is_derived_from } from '@self/analyzer/handlers/expressions/expression/member';
import { InvalidAssignmentTargetError, InvalidMemberAccessTargetError, MissingSetterError, PrivateMemberAccessError, ProtectedMemberAccessError, ReadonlyAssignmentError } from '@self/diagnostics/errors/access';
import { ComputedPropertyUnsupportedError } from '@self/diagnostics/errors/syntax';
import { MemberCollisionError, MemberNotFoundError, UndefinedSymbolError } from '@self/diagnostics/errors/resolution';
import { UnsupportedOperationError } from '@self/diagnostics/errors/access';

export function handle_assignment_expression(
   visitor: IMontenegroVisitor,
   //
   node: swc.AssignmentExpression
): void {
   if (node.left.type === 'MemberExpression') {
      const left_node = node.left;

      let property_name = '';

      if (left_node.property.type === 'Identifier') {
         if (left_node.property.value === 'prototype') {
            visitor.ctx.raise(new ReadonlyAssignmentError(visitor.ctx, left_node.property.span, 'prototype', 'prototype is read-only'));
            visitor.ctx.type_stack.push(Valtype.i32);

            return;
         }

         property_name = left_node.property.value;
      } else if (left_node.property.type === 'PrivateName') {
         property_name = visitor.z_$get_private_name(left_node.property);
      }

      if (left_node.object.type === 'Identifier') {
         const obj_name = left_node.object.value;

         const safe_prop_name = property_name.startsWith('#')
            ? property_name.replace('#', '_priv_')
            : property_name;

         const global_sym = visitor.ctx.global_registry.get(`${obj_name}_${safe_prop_name}`);

         if (global_sym) {
            if (!global_sym.mutable) {
               const normalized_class_name = visitor.ctx.type_alias_map.has(obj_name)
                  ? visitor.ctx.type_alias_map.get(obj_name)!.original_name
                  : obj_name;

               visitor.ctx.raise(new ReadonlyAssignmentError(visitor.ctx, left_node.property.span, property_name, `on class '${normalized_class_name}'`));
            }

            visitor.visitExpressionHinted(node.right, global_sym.wasm_type);

            const assigned_val_type = visitor.ctx.type_stack.pop();

            if (
               assigned_val_type != null
               && assigned_val_type !== global_sym.wasm_type
            ) {
               emit_widening(visitor, assigned_val_type, global_sym.wasm_type, node.right);
            }

            visitor.ctx.emitter.emit_op(Opcodes.global_set, global_sym.index);
            visitor.ctx.emitter.emit_op(Opcodes.global_get, global_sym.index);
            visitor.ctx.type_stack.push(global_sym.wasm_type);

            return;
         }
      }

      let mangled_class_name = visitor.z_$resolve_expression_ts_type(left_node.object);
      let lookup_name = mangled_class_name;
      let context_path = visitor.ctx.file_path;

      if (visitor.ctx.type_alias_map.has(mangled_class_name)) {
         const entry = visitor.ctx.type_alias_map.get(mangled_class_name)!;

         lookup_name = entry.original_name;
         context_path = entry.file_path;
      }

      const resolved_type = visitor.ctx.resolver.resolve(
         lookup_name,
         false,
         undefined,
         context_path
      );

      const accessor_info = find_accessor_recursive(
         visitor,
         resolved_type.canonical_string,
         property_name,
         visitor.ctx.file_path,
         resolved_type.source_path
      );

      const property_layout = find_property_recursive(
         visitor,
         resolved_type.canonical_string,
         property_name,
         visitor.ctx.file_path,
         resolved_type.source_path
      );

      if (
         accessor_info
         && property_layout
      ) {
         visitor.ctx.raise(new MemberCollisionError(visitor.ctx, left_node.property.span, property_name, lookup_name));
      }

      if (accessor_info) {
         const canonical_class = accessor_info.class_name;
         const def_path = normalize_path(accessor_info.file_path);
         const key = `${def_path}::${canonical_class}`;

         const mangled_target_class = visitor.ctx.reverse_type_alias_map.get(key) ?? canonical_class;
         const setter_name = `${mangled_target_class}_set_${property_name}`;
         const sig = visitor.ctx.function_registry.get(setter_name);

         if (!sig) {
            visitor.ctx.raise(new MissingSetterError(visitor.ctx, left_node.property.span, property_name));

            visitor.visitExpression(node.right);
            visitor.ctx.type_stack.pop();
            visitor.ctx.type_stack.push(Valtype.i32);

            return;
         }

         visitor.visitExpression(left_node.object);
         visitor.ctx.type_stack.pop();

         const val_type = sig.params[1] ?? Valtype.i32;
         visitor.visitExpressionHinted(node.right, val_type);
         const assigned_type = visitor.ctx.type_stack.pop();

         if (
            assigned_type != null
            && assigned_type !== val_type
         ) {
            emit_widening(visitor, assigned_type, val_type, node.right);
         }

         visitor.ctx.emitter.emit_op(Opcodes.call, sig.index);

         const getter_name = `${mangled_target_class}_get_${property_name}`;
         const get_sig = visitor.ctx.function_registry.get(getter_name);

         if (get_sig) {
            visitor.visitExpression(left_node.object);

            visitor.ctx.type_stack.pop();
            visitor.ctx.emitter.emit_op(Opcodes.call, get_sig.index);
            visitor.ctx.type_stack.push(get_sig.return_type ?? Valtype.i32);
         } else {
            visitor.ctx.type_stack.push(val_type);
         }

         return;
      }

      visitor.visitExpression(left_node.object);

      const base_type = visitor.ctx.type_stack.pop();

      if (base_type !== Valtype.i32) {
         visitor.ctx.raise(new InvalidMemberAccessTargetError(visitor.ctx, (left_node.object as swc.AssignmentExpression).span, base_type ?? 'void'));

         visitor.visitExpression(node.right);
         visitor.ctx.type_stack.pop();
         visitor.ctx.type_stack.push(Valtype.i32);

         return;
      }

      if (
         left_node.property.type !== 'Identifier'
         && left_node.property.type !== 'PrivateName'
      ) {
         visitor.ctx.raise(new ComputedPropertyUnsupportedError(visitor.ctx, left_node.property.span));

         visitor.visitExpression(node.right);
         visitor.ctx.type_stack.pop();
         visitor.ctx.type_stack.push(Valtype.i32);

         return;
      }

      if (!property_layout) {
         visitor.ctx.raise(new MemberNotFoundError(visitor.ctx, left_node.property.span, property_name, lookup_name));

         visitor.visitExpression(node.right);
         visitor.ctx.type_stack.pop();
         visitor.ctx.type_stack.push(Valtype.i32);

         return;
      }

      if (
         property_layout.read_only
         && visitor.ctx.write_context !== WriteContext.Constructor
      ) {
         visitor.ctx.raise(new ReadonlyAssignmentError(visitor.ctx, left_node.property.span, property_name, 'outside of constructor'));
      }

      const meta = visitor.ctx.registry.get_class_metadata(resolved_type.canonical_string, resolved_type.source_path, undefined);

      if (meta) {
         const member_meta = meta.members.get(`property::${property_name}`);

         const normalized_current_class = (
            visitor.ctx.active_class_context
            && visitor.ctx.type_alias_map.has(visitor.ctx.active_class_context)
         )
            ? visitor.ctx.type_alias_map.get(visitor.ctx.active_class_context)!.original_name
            : visitor.ctx.active_class_context;

         const is_private = (
            member_meta
            && member_meta.accessibility === 'private'
         )
            || property_name.startsWith('#');

         const is_protected = (
            member_meta
            && member_meta.accessibility === 'protected'
         );

         if (
            is_private
            && normalized_current_class !== lookup_name
         ) {
            visitor.ctx.raise(new PrivateMemberAccessError(visitor.ctx, left_node.property.span, property_name, lookup_name));
         }

         if (is_protected) {
            if (
               !normalized_current_class
               || !is_derived_from(visitor, normalized_current_class, lookup_name)
            ) {
               visitor.ctx.raise(new ProtectedMemberAccessError(visitor.ctx, left_node.property.span, property_name, lookup_name));
            }
         }
      }

      const property_wasm_type = visitor.ctx.resolve_wasm_type(property_layout.type, node);

      if (property_wasm_type == null) {
         visitor.visitExpression(node.right);
         visitor.ctx.type_stack.pop();
         visitor.ctx.type_stack.push(Valtype.i32);

         return;
      }

      visitor.visitExpressionHinted(node.right, property_wasm_type);

      const assigned_type = visitor.ctx.type_stack.pop();

      if (
         assigned_type != null
         && assigned_type !== property_wasm_type
      ) {
         emit_widening(visitor, assigned_type, property_wasm_type, node.right);
      }

      const val_temp_idx = visitor.ctx.local_index_counter++;
      visitor.ctx.emitter.add_local(property_wasm_type);
      visitor.ctx.emitter.emit_op(Opcodes.local_set, val_temp_idx);

      if (
         property_layout.binary_info.is_union
         && property_layout.is_optional
         && property_layout.binary_info.variants?.length === 1
      ) {
         const base_temp_idx = visitor.ctx.local_index_counter++;

         visitor.ctx.emitter.add_local(Valtype.i32);
         visitor.ctx.emitter.emit_op(Opcodes.local_set, base_temp_idx);
         visitor.ctx.emitter.emit_op(Opcodes.local_get, base_temp_idx);
         visitor.ctx.emitter.emit_const(1, Valtype.i32);
         visitor.ctx.emitter.emit_op(Opcodes.i32_store8, 0, property_layout.offset);

         const variant_info = property_layout.binary_info.variants[0]!.binary_info;
         const data_offset_in_struct = (1 + (variant_info.alignment - 1)) & ~(variant_info.alignment - 1);
         const total_offset = property_layout.offset + data_offset_in_struct;

         visitor.ctx.emitter.emit_op(Opcodes.local_get, base_temp_idx);
         visitor.ctx.emitter.emit_op(Opcodes.local_get, val_temp_idx);
         visitor.ctx.emitter.emit_store_n(property_wasm_type, variant_info.size, Math.log2(variant_info.alignment), total_offset);
         visitor.ctx.emitter.emit_op(Opcodes.local_get, val_temp_idx);
         visitor.ctx.type_stack.push(property_wasm_type);

         return;
      }

      if (property_layout.binary_info.is_nested_struct) {
         const base_temp_idx = visitor.ctx.local_index_counter++;

         visitor.ctx.emitter.add_local(Valtype.i32);
         visitor.ctx.emitter.emit_op(Opcodes.local_set, base_temp_idx);
         visitor.ctx.emitter.emit_op(Opcodes.local_get, base_temp_idx);

         if (property_layout.offset > 0) {
            visitor.ctx.emitter.emit_const(property_layout.offset, Valtype.i32);
            visitor.ctx.emitter.emit_op(Opcodes.i32_add);
         }

         visitor.ctx.emitter.emit_op(Opcodes.local_get, val_temp_idx);
         visitor.ctx.emitter.emit_const(property_layout.size, Valtype.i32);
         visitor.ctx.emitter.emit_op(Opcodes.memory_copy, 0, 0);
         visitor.ctx.emitter.emit_op(Opcodes.local_get, val_temp_idx);
         visitor.ctx.type_stack.push(property_wasm_type);

         return;
      }

      const alignment_power = Math.log2(property_layout.alignment);
      const memory_offset = property_layout.offset;

      visitor.ctx.emitter.emit_op(Opcodes.local_get, val_temp_idx);
      visitor.ctx.emitter.emit_store_n(property_wasm_type, property_layout.size, alignment_power, memory_offset);
      visitor.ctx.emitter.emit_op(Opcodes.local_get, val_temp_idx);
      visitor.ctx.type_stack.push(property_wasm_type);

      return;
   }

   if (node.left.type !== 'Identifier') {
      visitor.ctx.raise(new InvalidAssignmentTargetError(visitor.ctx, (node.left as swc.AssignmentExpression).span));

      visitor.visitExpression(node.right);
      visitor.ctx.type_stack.pop();
      visitor.ctx.type_stack.push(Valtype.i32);

      return;
   }

   const name = node.left.value;
   let local_target: LocalSymbol | undefined;
   let global_target: GlobalSymbol | undefined;

   try {
      local_target = visitor.ctx.resolve_local_symbol(name);
   } catch {
      global_target = visitor.ctx.resolve_global_symbol(name);
   }

   if (
      !local_target
      && !global_target
   ) {
      visitor.ctx.raise(new UndefinedSymbolError(visitor.ctx, node.left.span, name));

      visitor.visitExpression(node.right);
      visitor.ctx.type_stack.pop();
      visitor.ctx.type_stack.push(Valtype.i32);

      return;
   }

   const target_type = local_target
      ? local_target.wasm_type
      : global_target!.wasm_type;

   const target_idx = local_target
      ? local_target.index
      : global_target!.index;

   if (
      global_target
      && !global_target.mutable
   ) {
      visitor.ctx.raise(new ReadonlyAssignmentError(visitor.ctx, node.left.span, name, 'it is a readonly global/static'));
   }

   visitor.ctx.spill_all();

   if (node.operator === '=') {
      visitor.visitExpressionHinted(node.right, target_type);

      const expr_type = visitor.ctx.type_stack.pop();

      if (
         expr_type != null
         && expr_type !== target_type
      ) {
         emit_widening(visitor, expr_type, target_type, node);
      }

      if (local_target) {
         visitor.ctx.emitter.emit_op(Opcodes.local_tee, target_idx);
      } else {
         visitor.ctx.emitter.emit_op(Opcodes.global_set, target_idx);
         visitor.ctx.emitter.emit_op(Opcodes.global_get, target_idx);
      }

      visitor.ctx.type_stack.push(target_type);

      return;
   }

   if (['&&=', '||=', '??='].includes(node.operator)) {
      if (local_target) {
         visitor.ctx.emitter.emit_op(Opcodes.local_get, target_idx);
      } else {
         visitor.ctx.emitter.emit_op(Opcodes.global_get, target_idx);
      }

      if (node.operator === '&&=') {
         emit_truthy_check(visitor, target_type);

         visitor.ctx.emitter.emit_op(Opcodes.if, target_type);
         visitor.visitExpressionHinted(node.right, target_type);

         if (local_target) {
            visitor.ctx.emitter.emit_op(Opcodes.local_tee, target_idx);
         } else {
            visitor.ctx.emitter.emit_op(Opcodes.global_set, target_idx);
            visitor.ctx.emitter.emit_op(Opcodes.global_get, target_idx);
         }

         visitor.ctx.emitter.emit_op(Opcodes.else);

         if (local_target) {
            visitor.ctx.emitter.emit_op(Opcodes.local_get, target_idx);
         } else {
            visitor.ctx.emitter.emit_op(Opcodes.global_get, target_idx);
         }

         visitor.ctx.emitter.emit_op(Opcodes.end);
      } else if (node.operator === '||=') {
         emit_truthy_check(visitor, target_type);

         visitor.ctx.emitter.emit_op(Opcodes.i32_eqz);
         visitor.ctx.emitter.emit_op(Opcodes.if, target_type);
         visitor.visitExpressionHinted(node.right, target_type);

         if (local_target) {
            visitor.ctx.emitter.emit_op(Opcodes.local_tee, target_idx);
         } else {
            visitor.ctx.emitter.emit_op(Opcodes.global_set, target_idx);
            visitor.ctx.emitter.emit_op(Opcodes.global_get, target_idx);
         }

         visitor.ctx.emitter.emit_op(Opcodes.else);

         if (local_target) {
            visitor.ctx.emitter.emit_op(Opcodes.local_get, target_idx);
         } else {
            visitor.ctx.emitter.emit_op(Opcodes.global_get, target_idx);
         }

         visitor.ctx.emitter.emit_op(Opcodes.end);
      }

      visitor.ctx.type_stack.push(target_type);

      return;
   }

   if (local_target) {
      visitor.ctx.emitter.emit_op(Opcodes.local_get, target_idx);
   } else {
      visitor.ctx.emitter.emit_op(Opcodes.global_get, target_idx);
   }

   visitor.visitExpressionHinted(node.right, target_type);

   const r_type = visitor.ctx.type_stack.pop();

   if (
      r_type != null
      && r_type !== target_type
   ) {
      emit_widening(visitor, r_type, target_type, node);
   }

   try {
      emit_binary_op(visitor, node.operator, target_type, target_type === Valtype.v128);
   } catch (e) {
      visitor.ctx.raise(new UnsupportedOperationError(visitor.ctx, node.span, (e as Error).message));
   }

   if (local_target) {
      visitor.ctx.emitter.emit_op(Opcodes.local_tee, target_idx);
   } else {
      visitor.ctx.emitter.emit_op(Opcodes.global_set, target_idx);
      visitor.ctx.emitter.emit_op(Opcodes.global_get, target_idx);
   }

   visitor.ctx.type_stack.push(target_type);
}