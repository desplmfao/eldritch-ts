'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/src/codegen/propgen/collections/blob/index.ts
 */

import type { PropertyLayout, BinaryTypeInfo, MetadataProperty, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { generate_schema_layout_code } from '@eldritch-engine/guerrero-core/utils/schema';
import { get_effective_property_type } from '@eldritch-engine/guerrero-core/codegen/utils';
import { stringify_type_node } from '@eldritch-engine/guerrero-core/layout/parser';

import { NATIVE_PRIMITIVE_TYPE_DETAILS } from '@self/metadata';

export class DynamicBlobPropgen implements IPropertyCodegen {
   can_handle_type_node(
      strategy: ICodegenStrategy,
      //
      node: TypeNode
   ): boolean {
      if (
         node.kind === 'identifier'
         && node.name === 'blob'
      ) {
         return true;
      }

      if (
         node.kind === 'generic'
         && node.name === 'blob'
      ) {
         return true;
      }

      return false;
   }

   calculate_binary_info(
      strategy: ICodegenStrategy,
      resolver: ITypeResolver,
      //
      node: TypeNode,
      prop_metadata?: MetadataProperty,
      context_file_path?: string
   ): BinaryTypeInfo {
      let element_type_str = 'u8';

      if (node.kind === 'generic') {
         const type_arg = node.type_arguments[0];

         if (type_arg) {
            element_type_str = stringify_type_node(type_arg);
         }
      }

      return {
         size: POINTER_SIZE,
         alignment: POINTER_SIZE,
         is_dynamic: true,
         has_dynamic_data: true,
         is_ptr: true,
         element_type: element_type_str
      };
   }

   can_handle(
      strategy: ICodegenStrategy,
      property_layout: PropertyLayout
   ): boolean {
      const type_str = get_effective_property_type(property_layout);

      return type_str === 'blob'
         || type_str.startsWith('blob<');
   }

   get_required_imports(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): Set<string> {
      const imports = new Set([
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

      let array_ctor = 'Uint8Array';
      if (property_layout.binary_info.element_type) {
         array_ctor = this.z_$get_typed_array_ctor(property_layout.binary_info.element_type);
      }

      const type_name = is_optional ? `${array_ctor} | undefined` : array_ctor;

      return `\
   z_$${prop_key_str}: ${type_name};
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

      let array_ctor = 'Uint8Array';

      if (property_layout.binary_info.element_type) {
         array_ctor = this.z_$get_typed_array_ctor(property_layout.binary_info.element_type);
      }

      const type_name = is_optional
         ? `${array_ctor} | undefined`
         : array_ctor;

      const mw_start = strategy.generate_middleware_from_type('generate_getter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_getter_after_safety_check', property_layout, class_name);
      const mw_br = strategy.generate_middleware_from_type('generate_getter_before_return', property_layout, class_name);

      return `\
   get ${prop_key_str}(): ${type_name} {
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
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const setter_access = property_layout.read_only ? 'private set' : 'set';
      const prop_key_str = String(property_layout.property_key);
      const is_optional = property_layout.binary_info.is_optional;

      let array_ctor = 'Uint8Array';

      if (property_layout.binary_info.element_type) {
         array_ctor = this.z_$get_typed_array_ctor(property_layout.binary_info.element_type);
      }

      const property_setter = is_optional
         ? `value?: ${array_ctor}`
         : `value: ${array_ctor}`;

      const mw_start = strategy.generate_middleware_from_type('generate_setter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_setter_after_safety_check', property_layout, class_name);
      const mw_ba = strategy.generate_middleware_from_type('generate_setter_before_assignment', property_layout, class_name);
      const mw_end = strategy.generate_middleware_from_type('generate_setter_end', property_layout, class_name);

      const assignment_logic = is_optional
         ? `this.z_$${prop_key_str} = value ? new ${array_ctor}(value) : undefined;`
         : `this.z_$${prop_key_str} = new ${array_ctor}(value);`;

      return `\
   ${setter_access} ${prop_key_str}(${property_setter}) {
${mw_start}
${mw_asc}

${mw_ba}
      ${assignment_logic}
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

      const hash_call = is_optional
         ? `(this.${prop_key_str} ? deep_hash(this.${prop_key_str}) : 0)`
         : `deep_hash(this.${prop_key_str})`;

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
         this.${prop_key_str} !== other.${prop_key_str}${deep_eq_check}
      ) {
         return false;
      }\
`;
   }

   generate_constructor_extensions(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): {
      constructor_params?: string;
      this_assignments?: string;
      injected_properties?: string;
   } | undefined {
      return;
   }

   can_handle_as_standalone(
      type_node: TypeNode
   ): boolean {
      if (
         type_node.kind === 'identifier'
         && type_node.name === 'blob'
      ) {
         return true;
      }

      if (
         type_node.kind === 'generic'
         && type_node.name === 'blob'
      ) {
         return true;
      }

      return false;
   }

   generate_standalone_view_class(
      strategy: ICodegenStrategy,
      //
      type_node: TypeNode,
      class_name: string
   ): {
      code: string;
      imports: Set<string>;
      schema: SchemaLayout;
      internal_dependencies: Set<string>;
   } {
      const imports = new Set([
         'SchemaLayout',
         'POINTER_SIZE',
         'deep_hash',
         'deep_equal'
      ]);

      const schema: SchemaLayout = {
         class_name: class_name,
         total_size: POINTER_SIZE,
         alignment: POINTER_SIZE,
         has_dynamic_data: true,
         properties: []
      };

      let array_ctor = 'Uint8Array';

      if (
         type_node.kind === 'generic'
         && type_node.type_arguments.length > 0
      ) {
         const type_arg = type_node.type_arguments[0]!;
         const type_str = stringify_type_node(type_arg);

         array_ctor = this.z_$get_typed_array_ctor(type_str);
      }

      const code = `\
export class ${class_name} extends ${array_ctor} {
   static readonly z_$schema: SchemaLayout = ${generate_schema_layout_code(strategy, schema)};

   z_$hash(): number {
      return deep_hash(this);
   }

   z_$equals(other: any): boolean {
      return deep_equal(this, other);
   }
}
`;

      return {
         code,
         imports,
         schema,
         internal_dependencies: new Set()
      };
   }

   // amazing
   z_$get_typed_array_ctor(
      type_str: string
   ): string {
      const details = NATIVE_PRIMITIVE_TYPE_DETAILS.get(type_str);

      if (!details) {
         return 'Uint8Array';
      }

      switch (type_str) {
         case 'u8': {
            return 'Uint8Array';
         }

         case 'u16': {
            return 'Uint16Array';
         }

         case 'u32': {
            return 'Uint32Array';
         }

         case 'u64': {
            return 'BigUint64Array';
         }

         case 'i8': {
            return 'Int8Array';
         }

         case 'i16': {
            return 'Int16Array';
         }

         case 'i32': {
            return 'Int32Array';
         }

         case 'i64': {
            return 'BigInt64Array';
         }

         case 'f32': {
            return 'Float32Array';
         }

         case 'f64': {
            return 'Float64Array';
         }

         default: {
            return 'Uint8Array';
         }
      }
   }
}