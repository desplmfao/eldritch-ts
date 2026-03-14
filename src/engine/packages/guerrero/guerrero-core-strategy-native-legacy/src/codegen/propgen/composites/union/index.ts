'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/src/codegen/propgen/composites/union/index.ts
 */

import type { PropertyLayout, BinaryTypeInfo, UnionVariantMetadata, MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode, UnionTypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { TypeParser, stringify_type_node } from '@eldritch-engine/guerrero-core/layout/parser';
import { get_effective_property_type } from '@eldritch-engine/guerrero-core/codegen/utils';

import { NATIVE_PRIMITIVE_TYPE_DETAILS } from '@self/metadata';

export class UnionPropgen implements IPropertyCodegen {
   can_handle_type_node(
      strategy: ICodegenStrategy,
      //
      node: TypeNode
   ): boolean {
      return node.kind === 'union';
   }

   calculate_binary_info(
      strategy: ICodegenStrategy,
      resolver: ITypeResolver,
      //
      node: TypeNode,
      prop_metadata?: MetadataProperty,
      context_file_path?: string
   ): BinaryTypeInfo {
      if (node.kind !== 'union') {
         throw new Error('UnionPropgen expects union node');
      }

      let is_optional = false;

      const non_null_variants = node.variants
         .filter(
            (v) => {
               if (
                  v.kind === 'null'
                  || (
                     v.kind === 'identifier'
                     && v.name === 'undefined'
                  )
               ) {
                  is_optional = true;

                  return false;
               }

               return true;
            }
         );

      const variants = non_null_variants.map((v, i) => {
         const type_str = stringify_type_node(v);
         const resolved = resolver.resolve(type_str, false, undefined, context_file_path);

         return {
            type_string: type_str,
            tag: i + 1,
            binary_info: resolved.binary_type_info,
            schema: resolved.schema_layout
         } as UnionVariantMetadata;
      });

      let has_dynamic_data = false;
      let is_dynamic = false;
      let is_ptr = false;

      for (const v of variants) {
         if (v.binary_info.has_dynamic_data) {
            has_dynamic_data = true;
         }

         if (v.binary_info.is_dynamic) {
            is_dynamic = true;
         }

         if (v.binary_info.is_ptr) {
            is_ptr = true;
         }
      }

      return {
         size: POINTER_SIZE,
         alignment: POINTER_SIZE,
         is_union: true,
         is_ptr: is_ptr,
         is_dynamic: is_dynamic,
         has_dynamic_data: has_dynamic_data,
         variants: variants,
         is_optional: is_optional
      };
   }

   can_handle(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): boolean {
      if (!property_layout.binary_info.is_union) {
         return false;
      }

      if (
         property_layout.binary_info.is_optional
         && property_layout.binary_info.variants?.length === 1
      ) {
         return false;
      }

      return true;
   }

   get_required_imports(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): Set<string> {
      const type_to_check = get_effective_property_type(property_layout);
      const type_to_check_parsed = new TypeParser(type_to_check).parse() as UnionTypeNode;

      const imports = new Set<string>();

      for (const variant of type_to_check_parsed.variants) {
         if (variant.kind === 'identifier') {
            const codegen_name = strategy.get_type_name_for_codegen(variant.name);

            imports.add(codegen_name);
         }
      }

      return imports;
   }

   generate_private_view_field(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): string | undefined {
      const prop_key_str = String(property_layout.property_key);

      const type_to_check = get_effective_property_type(property_layout);
      const type_to_check_parsed = new TypeParser(type_to_check).parse() as UnionTypeNode;

      const valid_variants = type_to_check_parsed.variants.filter(v => v.kind !== 'null');
      const types = valid_variants.map(v => this.z_$get_native_type_str(strategy, v)).join(' | ');
      const optional_suffix = property_layout.binary_info.is_optional ? ' | undefined' : '';

      return `\
   z_$${prop_key_str}?: ${types}${optional_suffix};
`;
   }

   generate_getter(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const prop_key_str = String(property_layout.property_key);

      const type_to_check = get_effective_property_type(property_layout);
      const type_to_check_parsed = new TypeParser(type_to_check).parse() as UnionTypeNode;

      const valid_variants = type_to_check_parsed.variants.filter(v => v.kind !== 'null');
      const types = valid_variants.map(v => this.z_$get_native_type_str(strategy, v)).join(' | ');
      const optional_suffix = property_layout.binary_info.is_optional ? ' | undefined' : '';

      const mw_start = strategy.generate_middleware_from_type('generate_getter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_getter_after_safety_check', property_layout, class_name);
      const mw_br = strategy.generate_middleware_from_type('generate_getter_before_return', property_layout, class_name);

      return `\
   get ${prop_key_str}(): ${types}${optional_suffix} {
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
      const type_to_check = get_effective_property_type(property_layout);
      const node = new TypeParser(type_to_check).parse() as UnionTypeNode;

      const valid_variants = node.variants.filter(v => v.kind !== 'null');
      const types = valid_variants.map(v => this.z_$get_native_type_str(strategy, v)).join(' | ');
      const optional_suffix = property_layout.binary_info.is_optional ? ' | undefined' : '';

      const mw_start = strategy.generate_middleware_from_type('generate_setter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_setter_after_safety_check', property_layout, class_name);
      const mw_ba = strategy.generate_middleware_from_type('generate_setter_before_assignment', property_layout, class_name);
      const mw_end = strategy.generate_middleware_from_type('generate_setter_end', property_layout, class_name);

      return `\
   ${setter_access} ${prop_key_str}(value?: ${types}${optional_suffix}) {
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

   z_$get_native_type_str(
      strategy: ICodegenStrategy,
      //
      node: TypeNode
   ): string {
      const type_str = stringify_type_node(node);

      if (NATIVE_PRIMITIVE_TYPE_DETAILS.has(type_str)) {
         return NATIVE_PRIMITIVE_TYPE_DETAILS.get(type_str)!.ts_type;
      }

      if (type_str === 'str') {
         return 'string';
      }

      if (node.kind === 'array') {
         return `${this.z_$get_native_type_str(strategy, node.element_type)}[]`;
      }

      if (node.kind === 'identifier') {
         return strategy.get_type_name_for_codegen(node.name);
      }

      return 'any';
   }
}