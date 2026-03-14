'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/src/codegen/propgen/collections/string/index.ts
 */

import type { PropertyLayout, BinaryTypeInfo, MetadataProperty, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { generate_schema_layout_code } from '@eldritch-engine/guerrero-core/utils/schema';
import { get_effective_property_type } from '@eldritch-engine/guerrero-core/codegen/utils';

import { TypeParser } from '@eldritch-engine/guerrero-core/layout/parser';

export class DynamicStringPropgen implements IPropertyCodegen {
   can_handle_type_node(
      strategy: ICodegenStrategy,
      node: TypeNode
   ): boolean {
      return (
         node.kind === 'identifier'
         && node.name === 'str'
      )
         || node.kind === 'string_literal';
   }

   calculate_binary_info(
      strategy: ICodegenStrategy,
      resolver: ITypeResolver,
      node: TypeNode,
      prop_metadata?: MetadataProperty,
      context_file_path?: string
   ): BinaryTypeInfo {
      return {
         size: POINTER_SIZE,
         alignment: POINTER_SIZE,
         is_dynamic: true,
         has_dynamic_data: true,
         is_ptr: true
      };
   }

   can_handle(
      strategy: ICodegenStrategy,
      property_layout: PropertyLayout
   ): boolean {
      const type = get_effective_property_type(property_layout);
      const node = new TypeParser(type).parse();

      return this.can_handle_type_node(strategy, node);
   }

   get_required_imports(
      strategy: ICodegenStrategy,
      property_layout: PropertyLayout
   ): Set<string> {
      const imports = new Set(['hash_djb2']);

      if (property_layout.use_deep_equality) {
         imports.add('deep_equal');
      }

      return imports;
   }

   generate_private_view_field(
      strategy: ICodegenStrategy,
      property_layout: PropertyLayout
   ): string | undefined {
      const prop_key_str = String(property_layout.property_key);
      const is_optional = property_layout.binary_info.is_optional;

      const effective_type = get_effective_property_type(property_layout);
      const type_node = new TypeParser(effective_type).parse();

      let type_name = 'string';

      if (type_node.kind === 'string_literal') {
         type_name = `'${type_node.value}'`;
      }

      if (is_optional) {
         type_name += ' | undefined';
      }

      return `\
   z_$${prop_key_str}: ${type_name};
`;
   }

   generate_getter(
      strategy: ICodegenStrategy,
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const prop_key_str = String(property_layout.property_key);
      const is_optional = property_layout.binary_info.is_optional;

      const effective_type = get_effective_property_type(property_layout);
      const type_node = new TypeParser(effective_type).parse();

      let type_name = 'string';

      if (type_node.kind === 'string_literal') {
         type_name = `'${type_node.value}'`;
      }

      if (is_optional) {
         type_name += ' | undefined';
      }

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
      const setter_access = property_layout.read_only
         ? 'private set'
         : 'set';

      const prop_key_str = String(property_layout.property_key);
      const is_optional = property_layout.binary_info.is_optional;

      const effective_type = get_effective_property_type(property_layout);
      const type_node = new TypeParser(effective_type).parse();

      let value_type = 'string';
      let literal_check = '';

      if (type_node.kind === 'string_literal') {
         value_type = `'${type_node.value}'`;

         const check_cond = is_optional
            ? `value != null && value !== '${type_node.value}'`
            : `value !== '${type_node.value}'`;

         literal_check = `\
      /// #if IS_SAFETY_ENABLED
      if (${check_cond}) {
         throw new TypeError(\`invalid value '\${value}' for property '${prop_key_str}'. expected literal '${type_node.value}'\`);
      }
      /// #endif
`;
      }

      const property_setter = is_optional
         ? `value?: ${value_type}`
         : `value: ${value_type}`;

      const mw_start = strategy.generate_middleware_from_type('generate_setter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_setter_after_safety_check', property_layout, class_name);
      const mw_ba = strategy.generate_middleware_from_type('generate_setter_before_assignment', property_layout, class_name);
      const mw_end = strategy.generate_middleware_from_type('generate_setter_end', property_layout, class_name);

      return `\
   ${setter_access} ${prop_key_str}(${property_setter}) {
${mw_start}
${literal_check}
${mw_asc}

${mw_ba}
      this.z_$${prop_key_str} = value;
${mw_end}
   }\
`;
   }

   generate_hash_statement(
      strategy: ICodegenStrategy,
      property_layout: PropertyLayout,
      class_name: string
   ): string | undefined {
      const prop_key_str = String(property_layout.property_key);
      const is_optional = property_layout.binary_info.is_optional;

      let hash_call: string;

      if (is_optional) {
         hash_call = `(this.${prop_key_str} ? hash_djb2(this.${prop_key_str}) : 0)`;
      } else {
         hash_call = `hash_djb2(this.${prop_key_str})`;
      }

      return `\
      hash = (Math.imul(31, hash) + ${hash_call}) | 0;\
`;
   }

   generate_equals_statement(
      strategy: ICodegenStrategy,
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

   can_handle_as_standalone(
      type_node: TypeNode
   ): boolean {
      return type_node.kind === 'identifier'
         && type_node.name === 'str';
   }

   generate_standalone_view_class(
      strategy: ICodegenStrategy,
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
         'hash_djb2'
      ]);

      const schema: SchemaLayout = {
         class_name: class_name,
         total_size: POINTER_SIZE,
         alignment: POINTER_SIZE,
         has_dynamic_data: true,
         properties: []
      };

      const code = `\
export class ${class_name} extends String {
   static readonly z_$schema: SchemaLayout = ${generate_schema_layout_code(strategy, schema)};

   z_$hash(): number {
      return hash_djb2(this.toString());
   }

   z_$equals(other: any): boolean {
      return this.toString() === String(other);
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
}