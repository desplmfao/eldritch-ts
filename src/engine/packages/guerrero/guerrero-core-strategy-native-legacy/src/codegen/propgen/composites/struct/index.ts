'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/src/codegen/propgen/composites/struct/index.ts
 */

import type { PropertyLayout, BinaryTypeInfo, MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';
import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { get_effective_property_type } from '@eldritch-engine/guerrero-core/codegen/utils';
import { stringify_type_node } from '@eldritch-engine/guerrero-core/layout/parser';

export class StructPropgen implements IPropertyCodegen {
   can_handle_type_node(
      strategy: ICodegenStrategy,
      //
      node: TypeNode
   ): boolean {
      return node.kind === 'identifier'
         && !node.name.startsWith('___intr_');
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
         throw new Error(`StructPropgen expects identifier node, got ${node.kind}`);
      }

      if (
         node.name === 'Struct'
         && context_file_path
      ) {
         const resolved = strategy.registry.resolve_canonical_identifier(node.name, context_file_path);

         if (
            resolved.file_path
            && (
               resolved.file_path.includes('@eldritch-engine/type-utils')
               || resolved.file_path.includes('packages/type-utils')
            )
         ) {
            return {
               size: 0,
               alignment: 1,
               is_nested_struct: true,
               has_dynamic_data: false
            };
         }
      }

      const layout = strategy.registry.get_schema_layout(node.name, node.path, context_file_path);

      if (layout) {
         return {
            size: layout.total_size,
            alignment: layout.alignment,
            is_nested_struct: true,
            has_dynamic_data: layout.has_dynamic_data
         };
      }

      throw new Error(`unknown struct type '${stringify_type_node(node)}' in file '${context_file_path}'`);
   }

   can_handle(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): boolean {
      return (property_layout.binary_info.is_nested_struct ?? false)
         && property_layout.binary_info.element_count == null;
   }

   get_required_imports(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): Set<string> {
      const type_name = get_effective_property_type(property_layout);
      const view_info = strategy.get_or_generate_view_and_schema_for_type(type_name);
      const code_name = strategy.get_type_name_for_codegen(view_info.class_name);

      if (view_info.class_name.startsWith('___intr_')) {
         strategy.current_file_internal_imports?.add(view_info.class_name);
      }

      const imports = new Set([
         code_name,
         //
         'deep_hash'
      ]);

      if (property_layout.use_deep_equality) {
         imports.add('deep_equal');
      }

      return imports;
   }

   generate_private_view_field(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): string | undefined {
      const prop_key_str = String(property_layout.property_key);
      const is_optional = property_layout.binary_info.is_optional;

      const effective_type = get_effective_property_type(property_layout);
      const view_info = strategy.get_or_generate_view_and_schema_for_type(effective_type);
      const type_name = strategy.get_type_name_for_codegen(view_info.class_name);

      if (is_optional) {
         return `\
   z_$${prop_key_str}?: ${type_name};
`;
      } else {
         return `\
   z_$${prop_key_str}: ${type_name};
`;
      }
   }

   generate_getter(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const prop_key_str = String(property_layout.property_key);
      const is_optional = property_layout.binary_info.is_optional;

      const effective_type = get_effective_property_type(property_layout);
      const view_info = strategy.get_or_generate_view_and_schema_for_type(effective_type);
      const type_name = strategy.get_type_name_for_codegen(view_info.class_name);

      const return_type = is_optional
         ? `${type_name} | undefined`
         : type_name;

      const mw_start = strategy.generate_middleware_from_type('generate_getter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_getter_after_safety_check', property_layout, class_name);
      const mw_br = strategy.generate_middleware_from_type('generate_getter_before_return', property_layout, class_name);

      return `\
   get ${prop_key_str}(): ${return_type} {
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
      const is_optional = property_layout.binary_info.is_optional;

      const effective_type = get_effective_property_type(property_layout);
      const view_info = strategy.get_or_generate_view_and_schema_for_type(effective_type);
      const type_name = strategy.get_type_name_for_codegen(view_info.class_name);

      const parameter_setter = is_optional
         ? `value?: ${type_name}`
         : `value: ${type_name}`;

      const mw_start = strategy.generate_middleware_from_type('generate_setter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_setter_after_safety_check', property_layout, class_name);
      const mw_ba = strategy.generate_middleware_from_type('generate_setter_before_assignment', property_layout, class_name);
      const mw_end = strategy.generate_middleware_from_type('generate_setter_end', property_layout, class_name);

      return `\
   ${setter_access} ${prop_key_str}(${parameter_setter}) {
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
      const is_optional = property_layout.binary_info.is_optional;

      let hash_call: string;

      if (is_optional) {
         hash_call = `(this.${prop_key_str}?.z_$hash?.() ?? 0)`;
      } else {
         hash_call = `this.${prop_key_str}.z_$hash()`;
      }

      return `\
      hash = (Math.imul(31, hash) + ${hash_call}) | 0;\
`;
   }

   generate_equals_statement(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string | undefined {
      const prop_key_str = String(property_layout.property_key);

      const deep_eq_check = property_layout.use_deep_equality
         ? `\
         && !deep_equal(this.${prop_key_str}, other.${prop_key_str})\
`
         : '';

      return `\
      if (
         this.${prop_key_str} !== other.${prop_key_str}
         && !this.${prop_key_str}?.z_$equals?.(other.${prop_key_str})${deep_eq_check}
      ) {
         return false;
      }\
`;
   }
}