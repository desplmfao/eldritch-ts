'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/src/codegen/propgen/composites/abstract/index.ts
 */

import type { PropertyLayout, BinaryTypeInfo, MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';
import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { get_effective_property_type } from '@eldritch-engine/guerrero-core/codegen/utils';
import { POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

export class AbstractPropgen implements IPropertyCodegen {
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

      return meta?.is_abstract === true;
   }

   calculate_binary_info(
      strategy: ICodegenStrategy,
      resolver: ITypeResolver,
      //
      node: TypeNode,
      prop_metadata?: MetadataProperty,
      context_file_path?: string
   ): BinaryTypeInfo {
      return {
         size: POINTER_SIZE,
         alignment: POINTER_SIZE,
         is_abstract_type: true,
         has_dynamic_data: true,
         is_ptr: true,
         is_dynamic: true
      };
   }

   can_handle(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): boolean {
      if (property_layout.binary_info.is_abstract_type) {
         return true;
      }

      if (
         property_layout.binary_info.is_union
         && property_layout.binary_info.is_optional
         && property_layout.binary_info.variants?.length === 1
      ) {
         return property_layout.binary_info.variants[0]!.binary_info.is_abstract_type === true;
      }

      return false;
   }

   get_required_imports(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): Set<string> {
      return new Set([get_effective_property_type(property_layout)]);
   }

   generate_private_view_field(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): string | undefined {
      const prop_key_str = String(property_layout.property_key);
      const raw_type_name = get_effective_property_type(property_layout);
      const type_name = strategy.get_type_name_for_codegen(raw_type_name);

      return `\
   z_$${prop_key_str}?: ${type_name};
`;
   }

   generate_getter(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const prop_key_str = String(property_layout.property_key);
      const raw_type_name = get_effective_property_type(property_layout);
      const type_name = strategy.get_type_name_for_codegen(raw_type_name);

      const mw_start = strategy.generate_middleware_from_type('generate_getter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_getter_after_safety_check', property_layout, class_name);
      const mw_br = strategy.generate_middleware_from_type('generate_getter_before_return', property_layout, class_name);

      return `\
   get ${prop_key_str}(): ${type_name} | undefined {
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
      const setter_access = property_layout.read_only
         ? 'private set'
         : 'set';

      const prop_key_str = String(property_layout.property_key);
      const raw_type_name = get_effective_property_type(property_layout);
      const type_name = strategy.get_type_name_for_codegen(raw_type_name);

      const mw_start = strategy.generate_middleware_from_type('generate_setter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_setter_after_safety_check', property_layout, class_name);
      const mw_ba = strategy.generate_middleware_from_type('generate_setter_before_assignment', property_layout, class_name);
      const mw_end = strategy.generate_middleware_from_type('generate_setter_end', property_layout, class_name);

      return `\
   ${setter_access} ${prop_key_str}(value?: ${type_name}) {
${mw_start}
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
      hash = (Math.imul(31, hash) + (this.${prop_key_str}?.z_$hash?.() ?? 0)) | 0;\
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
      if (!this.${prop_key_str}?.z_$equals?.(other.${prop_key_str})) {
         const current_val = this.${prop_key_str};
         const other_val = other.${prop_key_str};

         if (current_val !== other_val) {
            return false;
         }
      }\
`;
   }
}