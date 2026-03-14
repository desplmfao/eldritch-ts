'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/src/codegen/propgen/special/enum/index.ts
 */

import type { PropertyLayout, BinaryTypeInfo, MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';
import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { get_effective_property_type } from '@eldritch-engine/guerrero-core/codegen/utils';

import { NATIVE_PRIMITIVE_TYPE_DETAILS } from '@self/metadata';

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

      const meta = strategy.registry.get_class_metadata(node.name, undefined, context_file_path ?? strategy.current_file_path);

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

      const details = NATIVE_PRIMITIVE_TYPE_DETAILS.get(base_type)!;

      const meta = strategy.registry.get_class_metadata(node.name, undefined, context_file_path ?? strategy.current_file_path);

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

      return new Set([type_name]);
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
   private static readonly $valid_${prop_key_str}_values = new Set(${valid_values});
   //\/ #endif
`;
   }

   generate_private_view_field(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): string | undefined {
      const prop_key_str = String(property_layout.property_key);
      const is_optional = property_layout.binary_info.is_optional;
      const type_name = strategy.get_type_name_for_codegen(get_effective_property_type(property_layout));

      return `\
   z_$${prop_key_str}${is_optional ? '?' : ''}: ${type_name};
`;
   }

   generate_getter(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const prop_key_str = String(property_layout.property_key);
      const is_optional = property_layout.binary_info.is_optional;
      const type_name = strategy.get_type_name_for_codegen(get_effective_property_type(property_layout));

      const mw_start = strategy.generate_middleware_from_type('generate_getter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_getter_after_safety_check', property_layout, class_name);
      const mw_br = strategy.generate_middleware_from_type('generate_getter_before_return', property_layout, class_name);

      return `\
   get ${prop_key_str}(): ${type_name}${is_optional ? ' | undefined' : ''} {
${mw_start}
${mw_asc}
      const result = this.z_$${prop_key_str};

${mw_br}
      return result;
   }\
`;
   }

   generate_setter(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const setter_access = property_layout.read_only ? 'private set' : 'set';
      const prop_key_str = String(property_layout.property_key);
      const static_set_name = `$valid_${prop_key_str}_values`;
      const is_optional = property_layout.binary_info.is_optional;
      const type_name = strategy.get_type_name_for_codegen(get_effective_property_type(property_layout));

      const safety_check = `\
      if (
         value != null
         && !${class_name}.${static_set_name}.has(value)
      ) {
         throw new RangeError(\`invalid value for enum '${type_name}'. received '\${value}'\`);
      }\
`;

      const mw_start = strategy.generate_middleware_from_type('generate_setter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_setter_after_safety_check', property_layout, class_name);
      const mw_ba = strategy.generate_middleware_from_type('generate_setter_before_assignment', property_layout, class_name);
      const mw_end = strategy.generate_middleware_from_type('generate_setter_end', property_layout, class_name);

      return `\
   ${setter_access} ${prop_key_str}(value: ${type_name}${is_optional ? ' | undefined' : ''}) {
${mw_start}
      //\/ #if IS_SAFETY_ENABLED
${safety_check}
      //\/ #endif
${mw_asc}

${mw_ba}
      this.z_$${prop_key_str} = value;
${mw_end}
   }\
`;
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
}