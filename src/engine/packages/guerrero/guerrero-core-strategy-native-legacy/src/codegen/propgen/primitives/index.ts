'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/src/codegen/propgen/primitives/index.ts
 */

import type { PropertyLayout, BinaryTypeInfo, MetadataProperty, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode, IdentifierTypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { NATIVE_PRIMITIVE_TYPE_DETAILS, NATIVE_PRIMITIVE_TYPES } from '@self/metadata';
import { generate_schema_layout_code } from '@eldritch-engine/guerrero-core/utils/schema';
import { get_effective_property_type } from '@eldritch-engine/guerrero-core/codegen/utils';

export class FixedPrimitivePropgen implements IPropertyCodegen {
   can_handle_type_node(
      strategy: ICodegenStrategy,
      node: TypeNode
   ): boolean {
      return node.kind === 'identifier'
         && NATIVE_PRIMITIVE_TYPES.has(node.name);
   }

   calculate_binary_info(
      strategy: ICodegenStrategy,
      resolver: ITypeResolver,
      node: TypeNode,
      prop_metadata?: MetadataProperty,
      context_file_path?: string
   ): BinaryTypeInfo {
      if (node.kind !== 'identifier') {
         throw new Error(`FixedPrimitivePropgen expects identifier node, got ${node.kind}`);
      }

      const details = NATIVE_PRIMITIVE_TYPE_DETAILS.get(node.name)!;

      return {
         size: details.size,
         alignment: details.alignment
      };
   }

   can_handle(
      strategy: ICodegenStrategy,
      property_layout: PropertyLayout
   ): boolean {
      const type_to_check = get_effective_property_type(property_layout);

      const is_fixed_primitive_str = NATIVE_PRIMITIVE_TYPES.has(type_to_check);
      const is_not_dynamic = !property_layout.binary_info.is_dynamic;
      const is_not_nested_struct = !property_layout.binary_info.is_nested_struct;
      const is_not_array = property_layout.binary_info.element_count == null;

      return is_fixed_primitive_str
         && is_not_dynamic
         && is_not_nested_struct
         && is_not_array;
   }

   get_required_imports(
      strategy: ICodegenStrategy,
      property_layout: PropertyLayout
   ): Set<string> {
      return new Set<string>();
   }

   generate_private_view_field(
      strategy: ICodegenStrategy,
      property_layout: PropertyLayout
   ): string | undefined {
      const prop_key_str = String(property_layout.property_key);
      const primitive_type = get_effective_property_type(property_layout);
      const details = NATIVE_PRIMITIVE_TYPE_DETAILS.get(primitive_type)!;
      const is_optional = property_layout.binary_info.is_optional;
      const type_name = is_optional ? `${details.ts_type} | undefined` : details.ts_type;

      return `\
   z_$${prop_key_str}?: ${type_name};
`;
   }

   generate_getter(
      strategy: ICodegenStrategy,
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const prop_key_str = String(property_layout.property_key);
      const private_field = `z_$${prop_key_str}`;
      const primitive_type = get_effective_property_type(property_layout);
      const details = NATIVE_PRIMITIVE_TYPE_DETAILS.get(primitive_type)!;
      const is_optional = property_layout.binary_info.is_optional;
      const ts_type = is_optional ? `${details.ts_type} | undefined` : details.ts_type;

      const comment_block = property_layout.description
         ? `\
   /**
    * ${property_layout.description.replace(/\n/g, '\n    * ')}
    */\
`
         : '';

      const mw_start = strategy.generate_middleware_from_type('generate_getter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_getter_after_safety_check', property_layout, class_name);
      const mw_br = strategy.generate_middleware_from_type('generate_getter_before_return', property_layout, class_name);

      return `\
${comment_block}
   get ${prop_key_str}(): ${ts_type} {
${mw_start}
${mw_asc}
      const result = this.${private_field};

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
      const private_field = `z_$${prop_key_str}`;
      const primitive_type = get_effective_property_type(property_layout);
      const details = NATIVE_PRIMITIVE_TYPE_DETAILS.get(primitive_type)!;
      const is_optional = property_layout.binary_info.is_optional;
      const ts_type = is_optional ? `${details.ts_type} | undefined` : details.ts_type;

      let safety_check = '';
      const value_check_start = is_optional ? `\
      if (value != null) {\
` : '';

      const value_check_end = is_optional ? `\
      }\
` : '';

      switch (details.data_type) {
         case 'boolean': {
            safety_check = `\
      if (typeof value !== 'boolean') {
         throw new TypeError(\`value for '${prop_key_str}' (\${value}) must be a boolean for type ${primitive_type}\`);
      }\
`;
            break;
         }
         case 'integer': {
            let condition = '';
            let min_val_str = String(details.min_value);
            let max_val_str = String(details.max_value);

            if (details.ts_type === 'bigint') {
               condition = `\
         typeof value !== 'bigint'
         || value < ${min_val_str}n
         || value > ${max_val_str}n\
`;
               min_val_str += 'n';
               max_val_str += 'n';
            } else {
               condition = `\
         typeof value !== 'number'
         || !Number.isInteger(value)
         || !Number.isFinite(value)
         || value < ${min_val_str}
         || value > ${max_val_str}\
`;
            }

            safety_check = `\
      if (
${condition}
      ) {
         throw new RangeError(\`value for '${prop_key_str}' (\${value}) is out of range for ${property_layout.type} (${min_val_str} - ${max_val_str})\`);
      }\
`;
            break;
         }

         case 'float': {
            safety_check = `\
      if (
         typeof value !== 'number' 
         || !Number.isFinite(value)
      ) {
         throw new TypeError(\`value for '${prop_key_str}' (\${value}) must be a finite number for type ${property_layout.type}\`);
      }\
`;
            break;
         }
      }

      const mw_start = strategy.generate_middleware_from_type('generate_setter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_setter_after_safety_check', property_layout, class_name);
      const mw_ba = strategy.generate_middleware_from_type('generate_setter_before_assignment', property_layout, class_name);
      const mw_end = strategy.generate_middleware_from_type('generate_setter_end', property_layout, class_name);

      return `\
   ${setter_access} ${prop_key_str}(value: ${ts_type}) {
${mw_start}
      //\/ #if IS_SAFETY_ENABLED
${value_check_start}
${safety_check.split('\n').map(l => '   ' + l).join('\n')}
${value_check_end}
      //\/ #endif
${mw_asc}

${mw_ba}
      this.${private_field} = value;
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
      const primitive_type = get_effective_property_type(property_layout);
      const details = NATIVE_PRIMITIVE_TYPE_DETAILS.get(primitive_type)!;

      if (details.ts_type === 'bigint') {
         return `\
      hash = (Math.imul(31, hash) + Number(this.${prop_key_str} ?? 0n)) | 0;\
`;
      }

      return `\
      hash = (Math.imul(31, hash) + (Number(this.${prop_key_str} ?? 0))) | 0;\
`;
   }

   generate_equals_statement(
      strategy: ICodegenStrategy,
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

   generate_constructor_extensions(
      strategy: ICodegenStrategy,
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
      return type_node.kind === 'identifier'
         && NATIVE_PRIMITIVE_TYPES.has(type_node.name);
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
      const primitive_node = type_node as IdentifierTypeNode;
      const details = NATIVE_PRIMITIVE_TYPE_DETAILS.get(primitive_node.name)!;

      const imports = new Set(['SchemaLayout']);
      const internal_dependencies = new Set<string>();

      const schema_layout: SchemaLayout = {
         class_name: class_name,
         total_size: details.size,
         alignment: details.alignment,
         has_dynamic_data: false,
         properties: []
      };

      const schema_code = generate_schema_layout_code(strategy, schema_layout);

      let base_class = 'Number';

      if (details.data_type === 'boolean') {
         base_class = 'Boolean';
      }
      if (details.ts_type === 'bigint') {
         base_class = 'Object';
      }

      const code = `\
export class ${class_name} extends ${base_class} {
   static readonly z_$schema: SchemaLayout = ${schema_code};

   constructor(value) {
      super(value);

      this.value = value;
   }
   
   value: ${details.ts_type};

   z_$hash(): number {
      ${details.ts_type === 'bigint' ? 'return Number(this.value ?? 0n) | 0;' : 'return Number(this.value ?? 0) | 0;'}
   }

   z_$equals(other: this): boolean {
      return this.value === other.value;
   }
}
`;

      return {
         code,
         imports,
         schema: schema_layout,
         internal_dependencies
      };
   }
}