'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/expressions/expression/member.ts
 */

import type * as swc from '@swc/core/index';

import type { PropertyLayout, ClassMemberMetadata } from '@eldritch-engine/type-utils/guerrero/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype, Opcodes } from '@eldritch-engine/type-utils/montenegro/wasm';

import { normalize_path } from '@eldritch-engine/utils/misc';
import { emit_default_value } from '@self/analyzer/utilities';

import { InvalidMemberAccessTargetError, PrivateMemberAccessError, ProtectedMemberAccessError, UnsafeOptionalAccessError } from '@self/diagnostics/errors/access';
import { ComputedPropertyUnsupportedError, SuperNotCalledError } from '@self/diagnostics/errors/syntax';
import { MemberNotFoundError } from '@self/diagnostics/errors/resolution';
import { UnsupportedTypeError } from '@self/diagnostics/errors/types';

export function is_derived_from(
   visitor: IMontenegroVisitor,
   //
   child: string,
   parent: string
): boolean {
   if (child === parent) {
      return true;
   }

   const meta = visitor.ctx.registry.get_class_metadata(child, undefined, visitor.ctx.file_path);

   if (!meta?.extends_type_names) {
      return false;
   }

   return meta.extends_type_names.some((p) => is_derived_from(visitor, p, parent));
}

export function find_accessor_recursive(
   visitor: IMontenegroVisitor,
   //
   class_name: string,
   member_name: string,
   context_path: string,
   explicit_path?: string
): {
   class_name: string;
   file_path: string;
   meta: ClassMemberMetadata;
} | undefined {
   const meta = visitor.ctx.registry.get_class_metadata(class_name, explicit_path, context_path);

   if (!meta) {
      return;
   }

   const accessor = meta.members.get(`accessor::${member_name}`);

   if (accessor) {
      return {
         class_name,
         file_path: meta.file_path,
         meta: accessor
      };
   }

   if (
      meta.extends_type_names
      && meta.extends_type_names.length > 0
   ) {
      const parent_name = meta.extends_type_names[0]!;
      const resolved_parent = visitor.ctx.resolver.resolve(parent_name, false, undefined, meta.file_path);

      return find_accessor_recursive(visitor, resolved_parent.canonical_string, member_name, context_path, resolved_parent.source_path);
   }

   return;
}

export function find_property_recursive(
   visitor: IMontenegroVisitor,
   //
   class_name: string,
   property_name: string,
   context_path: string,
   explicit_path?: string
): PropertyLayout | undefined {
   const schema = visitor.ctx.registry.get_schema_layout(class_name, explicit_path, context_path);

   if (schema) {
      const prop = schema.properties.find((p) => p.property_key === property_name);

      if (prop) {
         return prop;
      }
   }

   const meta = visitor.ctx.registry.get_class_metadata(class_name, explicit_path, context_path);

   if (
      meta?.extends_type_names
      && meta.extends_type_names.length > 0
   ) {
      const parent_name = meta.extends_type_names[0]!;
      const resolved_parent = visitor.ctx.resolver.resolve(parent_name, false, undefined, meta.file_path);

      return find_property_recursive(visitor, resolved_parent.canonical_string, property_name, context_path, resolved_parent.source_path);
   }

   return;
}

export function handle_member_expression(
   visitor: IMontenegroVisitor,
   //
   node: swc.MemberExpression
): void {
   let property_name = '';

   if (node.property.type === 'Identifier') {
      property_name = node.property.value;
   } else if (node.property.type === 'PrivateName') {
      property_name = visitor.z_$get_private_name(node.property);
   }

   if (node.object.type === 'Identifier') {
      const obj_name = node.object.value;
      const safe_prop_name = property_name.startsWith('#') ? property_name.replace('#', '_priv_') : property_name;
      const global_sym = visitor.ctx.global_registry.get(`${obj_name}_${safe_prop_name}`);

      if (global_sym) {
         visitor.ctx.emitter.emit_op(Opcodes.global_get, global_sym.index);
         visitor.ctx.type_stack.push(global_sym.wasm_type);

         return;
      }
   }

   if (
      node.object.type === 'ThisExpression'
      && visitor.ctx.active_member_context === 'constructor'
      && visitor.z_$is_derived_class
      && !visitor.z_$super_called
   ) {
      visitor.ctx.raise(new SuperNotCalledError(visitor.ctx, node.object.span));
   }

   let mangled_class_name = visitor.z_$resolve_expression_ts_type(node.object);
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

   if (
      accessor_info
      && accessor_info.meta.kind === 'accessor'
   ) {
      const canonical_class = accessor_info.class_name;
      const def_path = normalize_path(accessor_info.file_path);
      const key = `${def_path}::${canonical_class}`;

      const mangled_target_class = visitor.ctx.reverse_type_alias_map.get(key) ?? canonical_class;
      const getter_name = `${mangled_target_class}_get_${property_name}`;
      const sig = visitor.ctx.function_registry.get(getter_name);

      if (sig) {
         visitor.visitExpression(node.object);
         visitor.ctx.type_stack.pop();

         visitor.ctx.emitter.emit_op(Opcodes.call, sig.index);

         if (sig.return_type) {
            visitor.ctx.type_stack.push(sig.return_type);
         }

         return;
      }
   }

   visitor.visitExpression(node.object);

   const base_type = visitor.ctx.type_stack.pop();

   if (base_type !== Valtype.i32) {
      visitor.ctx.raise(new InvalidMemberAccessTargetError(visitor.ctx, (node.object as swc.MemberExpression).span, base_type ?? 'void'));
      visitor.ctx.type_stack.push(Valtype.i32);

      return;
   }

   if (
      node.property.type !== 'Identifier'
      && node.property.type !== 'PrivateName'
   ) {
      visitor.ctx.raise(new ComputedPropertyUnsupportedError(visitor.ctx, node.property.span));
      visitor.ctx.type_stack.push(Valtype.i32);

      return;
   }

   const property_layout = find_property_recursive(
      visitor,
      resolved_type.canonical_string,
      property_name,
      visitor.ctx.file_path,
      resolved_type.source_path
   );

   if (!property_layout) {
      visitor.ctx.raise(new MemberNotFoundError(visitor.ctx, node.property.span, property_name, lookup_name));
      visitor.ctx.type_stack.push(Valtype.i32);

      return;
   }

   if (
      property_layout.is_optional
      && property_layout.default_value == null
   ) {
      const in_optional_chain = visitor.ctx.control_stack
         .some((f) => f.kind === 'breakable'
            && !f.is_loop_instruction);

      if (!in_optional_chain) {
         visitor.ctx.raise(new UnsafeOptionalAccessError(visitor.ctx, node.property.span, property_name));
      }
   }

   const meta = visitor.ctx.registry.get_class_metadata(resolved_type.canonical_string, resolved_type.source_path, undefined);

   if (meta) {
      let current_meta: typeof meta | undefined = meta;
      let member_meta: { accessibility: string; } | undefined;

      while (current_meta) {
         member_meta = (
            current_meta.members.get(`property::${property_name}`)
            || current_meta.members.get(`accessor::${property_name}`)
         );

         if (member_meta) {
            break;
         }

         if (
            current_meta.extends_type_names
            && current_meta.extends_type_names.length > 0
         ) {
            const parent_name = current_meta.extends_type_names[0]!;
            const resolved_parent = visitor.ctx.resolver.resolve(parent_name, false, undefined, current_meta.file_path);

            current_meta = visitor.ctx.registry.get_class_metadata(resolved_parent.canonical_string, resolved_parent.source_path, undefined);
         } else {
            current_meta = undefined;
         }
      }

      if (member_meta) {
         const is_private = member_meta.accessibility === 'private'
            || property_name.startsWith('#');

         const is_protected = member_meta.accessibility === 'protected';

         const normalized_current_class = (
            visitor.ctx.active_class_context
            && visitor.ctx.type_alias_map.has(visitor.ctx.active_class_context)
         )
            ? visitor.ctx.type_alias_map.get(visitor.ctx.active_class_context)!.original_name
            : visitor.ctx.active_class_context;

         if (
            is_private
            && normalized_current_class !== lookup_name
         ) {
            visitor.ctx.raise(new PrivateMemberAccessError(visitor.ctx, node.property.span, property_name, lookup_name));
         }

         if (is_protected) {
            if (
               !normalized_current_class
               || !is_derived_from(visitor, normalized_current_class, lookup_name)
            ) {
               visitor.ctx.raise(new ProtectedMemberAccessError(visitor.ctx, node.property.span, property_name, lookup_name));
            }
         }
      }
   }

   const property_wasm_type = visitor.ctx.resolve_wasm_type(property_layout.type, node);

   if (property_wasm_type == null) {
      visitor.ctx.raise(new UnsupportedTypeError(visitor.ctx, node.property.span, property_layout.type));
      visitor.ctx.type_stack.push(Valtype.i32);

      return;
   }

   if (
      property_layout.binary_info.is_union
      && property_layout.is_optional
      && property_layout.binary_info.variants?.length === 1
   ) {
      const temp_base_idx = visitor.ctx.local_index_counter++;

      visitor.ctx.emitter.add_local(Valtype.i32);
      visitor.ctx.emitter.emit_op(Opcodes.local_set, temp_base_idx);
      visitor.ctx.emitter.emit_op(Opcodes.local_get, temp_base_idx);
      visitor.ctx.emitter.emit_op(Opcodes.i32_load8_u, 0, property_layout.offset);
      visitor.ctx.emitter.emit_op(Opcodes.if, property_wasm_type);

      const variant_info = property_layout.binary_info.variants[0]!.binary_info;
      const data_offset_in_struct = (1 + (variant_info.alignment - 1)) & ~(variant_info.alignment - 1);
      const total_offset = property_layout.offset + data_offset_in_struct;

      visitor.ctx.emitter.emit_op(Opcodes.local_get, temp_base_idx);
      visitor.ctx.emitter.emit_load_n(property_wasm_type, variant_info.size, Math.log2(variant_info.alignment), total_offset, false);
      visitor.ctx.emitter.emit_op(Opcodes.else);

      emit_default_value(visitor, property_wasm_type);

      visitor.ctx.emitter.emit_op(Opcodes.end);
      visitor.ctx.type_stack.push(property_wasm_type);

      return;
   }

   if (property_layout.binary_info.is_nested_struct) {
      if (property_layout.offset > 0) {
         visitor.ctx.emitter.emit_const(property_layout.offset, Valtype.i32);
         visitor.ctx.emitter.emit_op(Opcodes.i32_add);
      }

      visitor.ctx.type_stack.push(property_wasm_type);

      return;
   }

   let signed = true;

   const memory_offset = property_layout.offset;
   const type_str = property_layout.type;

   switch (type_str) {
      case 'u8':
      case 'u16':
      case 'u32':
      case 'u64':
      case 'bool':
      case 'boolean': {
         signed = false;

         break;
      }
   }

   visitor.ctx.emitter.emit_load_n(property_wasm_type, property_layout.size, Math.log2(property_layout.alignment), memory_offset, signed);
   visitor.ctx.type_stack.push(property_wasm_type);
}