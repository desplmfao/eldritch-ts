'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/codegen/propgen/special/enum/index.ts
 */

import type { PropertyLayout, BinaryTypeInfo, MetadataProperty, UnionVariantMetadata } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';
import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { PRIMITIVE_TYPE_DETAILS } from '@self/metadata';

import { get_effective_property_type } from '@eldritch-engine/guerrero-core/codegen/utils';

export class EnumPropgen implements IPropertyCodegen {
   can_handle_type_node(
      strategy: ICodegenStrategy,
      //
      node: TypeNode,
      context_file_path?: string
   ): boolean {
      if (node.kind !== 'identifier') {
         return false;
      }

      const meta = strategy.registry.get_class_metadata(node.name, node.path, context_file_path ?? strategy.current_file_path);

      return meta?.definition_type === 'enum';
   }

   calculate_binary_info(
      strategy: ICodegenStrategy,
      resolver: ITypeResolver,
      //
      node: TypeNode,
      prop_metadata?: MetadataProperty,
      context_file_path?: string
   ): BinaryTypeInfo {
      if (node.kind !== 'identifier') {
         throw new Error('expects identifier node');
      }

      const base_type = prop_metadata?.enum_base_type
         ?? 'u8';

      const details = PRIMITIVE_TYPE_DETAILS.get(base_type)!;

      const meta = strategy.registry.get_class_metadata(node.name, node.path, context_file_path ?? strategy.current_file_path);

      if (meta?.enum_members) {
         for (const member of meta.enum_members) {
            if (
               (
                  details.min_value != null
                  && member.value < details.min_value
               )
               || (
                  details.max_value != null
                  && member.value > details.max_value
               )
            ) {
               throw new Error(`enum member '${node.name}.${member.name}' value (${member.value}) exceeds the maximum value for its base type '${base_type}' (${details.max_value})`);
            }
         }
      }

      return {
         size: details.size,
         alignment: details.alignment,
         is_enum: true
      };
   }

   can_handle(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): boolean {
      return property_layout.binary_info.is_enum
         ?? false;
   }

   get_required_imports(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): Set<string> {
      const type_name = get_effective_property_type(property_layout);
      const codegen_name = strategy.get_type_name_for_codegen(type_name);

      return new Set([codegen_name]);
   }

   generate_private_static_field(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): string | undefined {
      if (
         !property_layout.enum_members
         || property_layout.enum_members.length === 0
      ) {
         return;
      }

      const prop_key_str = String(property_layout.property_key);
      const valid_values = `[${property_layout.enum_members.map(m => m.value).join(', ')}]`;

      return `\
   //\/ #if IS_SAFETY_ENABLED
   static readonly $valid_${prop_key_str}_values = new Set(${valid_values});
   //\/ #endif
`;
   }

   generate_getter(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const is_optional = property_layout.binary_info.is_optional;
      const base_type = property_layout.enum_base_type ?? 'u8';
      const details = PRIMITIVE_TYPE_DETAILS.get(base_type)!;
      const prop_key_str = String(property_layout.property_key);

      const effective_type = get_effective_property_type(property_layout);
      const enum_type_name = strategy.get_type_name_for_codegen(effective_type);

      const shift_expr = details.shift > 0
         ? ` >> ${details.shift}`
         : '';

      const mw_start = strategy.generate_middleware_from_type('generate_getter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_getter_after_safety_check', property_layout, class_name);
      const mw_br = strategy.generate_middleware_from_type('generate_getter_before_return', property_layout, class_name);

      if (is_optional) {
         return `\
   get ${prop_key_str}(): ${enum_type_name} | undefined {
${mw_start}
      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;
      const presence_flag = this.z_$views.u8[this.z_$byte_offset + prop_schema.offset]!;

      if (presence_flag === 0) {
         return;
      }
${mw_asc}

      const data_offset = (this.z_$byte_offset + prop_schema.offset + 1 + (prop_schema.alignment - 1)) & ~(prop_schema.alignment - 1);

      const result = this.z_$views.${details.view_name}[data_offset${shift_expr}]! as ${enum_type_name};
${mw_br}
      return result;
   }\
`;
      } else {
         return `\
   get ${prop_key_str}(): ${enum_type_name} {
${mw_start}
      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;
${mw_asc}

      const result = this.z_$views.${details.view_name}[(this.z_$byte_offset + prop_schema.offset)${shift_expr}]! as ${enum_type_name};
${mw_br}
      return result;
   }\
`;
      }
   }

   generate_setter(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const setter_access = property_layout.read_only
         ? 'private set'
         : 'set';

      const is_optional = property_layout.binary_info.is_optional;
      const base_type = property_layout.enum_base_type ?? 'u8';
      const details = PRIMITIVE_TYPE_DETAILS.get(base_type)!;
      const prop_key_str = String(property_layout.property_key);

      const effective_type = get_effective_property_type(property_layout);
      const enum_type_name = strategy.get_type_name_for_codegen(effective_type);

      const shift_expr = details.shift > 0
         ? ` >> ${details.shift}`
         : '';

      const static_set_name = `$valid_${prop_key_str}_values`;

      const safety_check = `\
      if (
         value != null
         && !${class_name}.${static_set_name}.has(value)
      ) {
         throw new RangeError(\`invalid value for enum '${enum_type_name}'. received '\${value}'\`);
      }\
`;

      const mw_start = strategy.generate_middleware_from_type('generate_setter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_setter_after_safety_check', property_layout, class_name);
      const mw_ba = strategy.generate_middleware_from_type('generate_setter_before_assignment', property_layout, class_name);
      const mw_end = strategy.generate_middleware_from_type('generate_setter_end', property_layout, class_name);

      if (is_optional) {
         return `\
   ${setter_access} ${prop_key_str}(value: ${enum_type_name} | undefined) {
${mw_start}
      //\/ #if IS_SAFETY_ENABLED
${safety_check}
      //\/ #endif
${mw_asc}

      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;

      if (value == null) {
         this.z_$views.u8[this.z_$byte_offset + prop_schema.offset] = 0;
${mw_end}
         return;
      }

      this.z_$views.u8[this.z_$byte_offset + prop_schema.offset] = 1;

      const data_offset = (this.z_$byte_offset + prop_schema.offset + 1 + (prop_schema.alignment - 1)) & ~(prop_schema.alignment - 1);
${mw_ba}
      this.z_$views.${details.view_name}[data_offset${shift_expr}] = value;
${mw_end}
   }\
`;
      } else {
         return `\
   ${setter_access} ${prop_key_str}(value: ${enum_type_name}) {
${mw_start}
      //\/ #if IS_SAFETY_ENABLED
${safety_check}
      //\/ #endif
${mw_asc}

      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;
${mw_ba}
      this.z_$views.${details.view_name}[(this.z_$byte_offset + prop_schema.offset)${shift_expr}] = value;
${mw_end}
   }\
`;
      }
   }

   generate_hash_statement(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string | undefined {
      const prop_key_str = String(property_layout.property_key);

      return `\
      hash = (Math.imul(31, hash) + (this.${prop_key_str} | 0)) | 0;\
`;
   }

   generate_equals_statement(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string | undefined {
      const prop_key_str = String(property_layout.property_key);

      return `\
      if (this.${prop_key_str} !== other.${prop_key_str}) {
         return false;
      }\
`;
   }

   generate_union_getter_case(
      strategy: ICodegenStrategy,
      //
      variant: UnionVariantMetadata,
      property_layout: PropertyLayout,
      class_name: string
   ): string | undefined {
      const base_type = property_layout.enum_base_type ?? 'u8';
      const details = PRIMITIVE_TYPE_DETAILS.get(base_type)!;
      const shift_expr = details.shift > 0 ? ` >> ${details.shift}` : '';

      return `\
            case ${variant.tag}: {
               return this.z_$views.${details.view_name}[data_offset${shift_expr}]!;
            }\
`;
   }

   generate_union_setter_case(
      strategy: ICodegenStrategy,
      //
      variant: UnionVariantMetadata,
      property_layout: PropertyLayout,
      class_name: string
   ): string | undefined {
      const base_type = property_layout.enum_base_type ?? 'u8';
      const details = PRIMITIVE_TYPE_DETAILS.get(base_type)!;

      const shift_expr = details.shift > 0
         ? ` >> ${details.shift}`
         : '';

      return `\
      if (typeof value === 'number') {
         new_tag = ${variant.tag};

         if (current_tag !== new_tag) {
            free_and_clear_current();

            this.z_$views.u8[tag_offset] = new_tag;
         }

         this.z_$views.${details.view_name}[data_offset${shift_expr}] = value;
      }\
`;
   }

   generate_union_free_case(
      strategy: ICodegenStrategy,
      //
      variant: UnionVariantMetadata,
      property_layout: PropertyLayout
   ): string | undefined {
      return `case ${variant.tag}: break; // nop`;
   }
}