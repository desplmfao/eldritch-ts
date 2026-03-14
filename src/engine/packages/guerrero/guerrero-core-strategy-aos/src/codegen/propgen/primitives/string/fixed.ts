'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/codegen/propgen/primitives/string/fixed.ts
 */

import type { PropertyLayout, BinaryTypeInfo, MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { stringify_type_node } from '@eldritch-engine/guerrero-core/layout/parser';

export class FixedStringPropgen implements IPropertyCodegen {
   can_handle_type_node(
      strategy: ICodegenStrategy,
      //
      node: TypeNode
   ): boolean {
      return node.kind === 'generic'
         && node.name === 'char';
   }

   calculate_binary_info(
      strategy: ICodegenStrategy,
      resolver: ITypeResolver,
      //
      node: TypeNode,
      prop_metadata?: MetadataProperty,
      context_file_path?: string
   ): BinaryTypeInfo {
      if (node.kind !== 'generic') {
         throw new Error(`${FixedStringPropgen.name} expects generic node, got ${node.kind}`);
      }

      if (node.type_arguments.length !== 1) {
         throw new Error(`char<L> expects exactly 1 argument (length), got ${node.type_arguments.length}`);
      }

      const len_node = node.type_arguments[0]!;
      let length: number;

      if (len_node.kind === 'identifier') {
         length = Number.parseInt(len_node.name, 10);
      } else {
         const str = stringify_type_node(len_node);

         length = Number.parseInt(str, 10);
      }

      if (
         Number.isNaN(length)
         || length <= 0
      ) {
         throw new Error(`char<L> requires a positive integer length, got: ${length}`);
      }

      return {
         size: length,
         alignment: 1,
         has_dynamic_data: false,
         is_ptr: false
      };
   }

   can_handle(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): boolean {
      // amazing
      return property_layout.type.startsWith('char<');
   }

   get_required_imports(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): Set<string> {
      return new Set<string>();
   }

   generate_getter(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const prop_key_str = String(property_layout.property_key);

      const mw_start = strategy.generate_middleware_from_type('generate_getter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_getter_after_safety_check', property_layout, class_name);
      const mw_br = strategy.generate_middleware_from_type('generate_getter_before_return', property_layout, class_name);

      const byte_length = property_layout.size;
      const offset_prop = `prop_schema.offset`;

      return `\
   get ${prop_key_str}(): string {
${mw_start}
      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;
      const start = this.z_$byte_offset + ${offset_prop};
      const max_len = ${byte_length};
      
      const full_slice = this.z_$views.u8.subarray(start, start + max_len);

      let valid_len = 0;
      
      while(valid_len < max_len && full_slice[valid_len] !== 0) {
         valid_len++;
      }

${mw_asc}
      const result = new TextDecoder().decode(full_slice.subarray(0, valid_len)); // cache the text decoder?

${mw_br}
      return result;
   }\
`;
   }

   generate_setter(
      strategy: ICodegenStrategy,
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const prop_key_str = String(property_layout.property_key);

      const mw_start = strategy.generate_middleware_from_type('generate_setter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_setter_after_safety_check', property_layout, class_name);
      const mw_ba = strategy.generate_middleware_from_type('generate_setter_before_assignment', property_layout, class_name);
      const mw_end = strategy.generate_middleware_from_type('generate_setter_end', property_layout, class_name);

      const byte_length = property_layout.size;

      return `\
   set ${prop_key_str}(value: string) {
${mw_start}
      //\/ #if IS_SAFETY_ENABLED
      if (typeof value !== 'string') {
         throw new TypeError(\`value must be a string\`);
      }
      //\/ #endif
${mw_asc}
      
      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;
      const start = this.z_$byte_offset + prop_schema.offset;
      const max_len = ${byte_length};

${mw_ba}
      const encoded = new TextEncoder().encode(value); // cache the text encoder?
      const write_len = Math.min(encoded.length, max_len);
      
      const dest = this.z_$views.u8.subarray(start, start + max_len);
      
      dest.set(encoded.subarray(0, write_len));
      
      if (write_len < max_len) {
         dest.fill(0, write_len);
      }
${mw_end}
   }\
`;
   }
}