'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/codegen/propgen/primitives/index.ts
 */

import type { PropertyLayout, SchemaLayout, BinaryTypeInfo, MetadataProperty, UnionVariantMetadata } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode, IdentifierTypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { generate_schema_layout_code } from '@eldritch-engine/guerrero-core/utils/schema';
import { get_effective_property_type } from '@eldritch-engine/guerrero-core/codegen/utils';

import { PRIMITIVE_TYPE_DETAILS, PRIMITIVE_TYPES } from '@self/metadata';

export class FixedPrimitivePropgen implements IPropertyCodegen {
   can_handle_type_node(
      strategy: ICodegenStrategy,
      //
      node: TypeNode
   ): boolean {
      return node.kind === 'identifier'
         && PRIMITIVE_TYPES.has(node.name);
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
         throw new Error(`FixedPrimitivePropgen expects identifier node, got ${node.kind}`);
      }

      const details = PRIMITIVE_TYPE_DETAILS.get(node.name)!;

      return {
         size: details.size,
         alignment: details.alignment
      };
   }

   can_handle(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): boolean {
      const type_to_check = get_effective_property_type(property_layout);

      const is_fixed_primitive_str = PRIMITIVE_TYPES.has(type_to_check);
      const is_not_dynamic = !property_layout.binary_info.is_dynamic;
      const is_not_nested_struct = !property_layout.binary_info.is_nested_struct;
      const is_not_array = property_layout.binary_info.element_count == null;

      return is_fixed_primitive_str
         && is_not_dynamic
         && is_not_nested_struct
         && is_not_array;
   }

   can_handle_as_standalone(
      type_node: TypeNode
   ): boolean {
      return type_node.kind === 'identifier'
         && PRIMITIVE_TYPES.has(type_node.name);
   }

   generate_standalone_view_class(
      strategy: ICodegenStrategy,
      //
      type_node: IdentifierTypeNode,
      class_name: string
   ): {
      code: string;
      imports: Set<string>;
      schema: SchemaLayout;
      internal_dependencies: Set<string>;
   } {
      const details = PRIMITIVE_TYPE_DETAILS.get(type_node.name)!;
      const ts_type = details.ts_type;

      const shift_expr = details.shift > 0
         ? ` >> ${details.shift}`
         : '';

      let getter_impl_pv = `this.z_$views.${details.view_name}[this.z_$byte_offset${shift_expr}]!`;

      if (details.data_type === 'boolean') {
         getter_impl_pv = `!!(${getter_impl_pv})`;
      }

      const imports = new Set([
         'PrimitiveView',
         'SchemaLayout'
      ]);

      const schema_layout: SchemaLayout = {
         class_name: class_name,
         total_size: details.size,
         alignment: details.alignment,
         has_dynamic_data: false,
         properties: []
      };

      const schema_code = generate_schema_layout_code(strategy, schema_layout, class_name);

      const code = `\
export class ${class_name} extends PrimitiveView<${ts_type}> {

   static readonly z_$schema: SchemaLayout = ${schema_code};

   get value(): ${ts_type} {
      return ${getter_impl_pv};
   }

   set value(v: ${ts_type}) {
      this.z_$views.${details.view_name}[this.z_$byte_offset${shift_expr}] = ${details.data_type === 'boolean' ? 'v ? 1 : 0' : 'v'};
   }
}\
`;

      return {
         code,
         imports,
         schema: schema_layout,
         internal_dependencies: new Set()
      };
   }

   generate_getter(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const is_optional = property_layout.binary_info.is_optional;
      const base_type_str = get_effective_property_type(property_layout);
      const details = PRIMITIVE_TYPE_DETAILS.get(base_type_str);

      if (!details) {
         throw new Error(`no details found for primitive type '${base_type_str}' during getter generation`);
      }

      const prop_key_str = String(property_layout.property_key);

      const ts_type = is_optional
         ? `${details.ts_type} | undefined`
         : details.ts_type;

      const shift_expr = details.shift > 0
         ? ` >> ${details.shift}`
         : '';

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

      if (
         property_layout.bit_width != null
         && property_layout.bit_offset != null
      ) {
         return `\
${comment_block}
   get ${prop_key_str}(): ${ts_type} {
${mw_start}
      const container_offset = this.z_$byte_offset + ${property_layout.offset};
      const container_value = this.z_$views.u32[container_offset >> 2]!;
      const value = (container_value >> ${property_layout.bit_offset}) & ((1 << ${property_layout.bit_width}) - 1);
${mw_asc}
${mw_br}
      ${details.data_type === 'boolean' ? 'return !!value;' : 'return value;'}
   }\
`;
      }

      if (is_optional) {
         return `\
${comment_block}
   get ${prop_key_str}(): ${ts_type} {
${mw_start}
      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;
      const presence_flag = this.z_$views.u8[this.z_$byte_offset + prop_schema.offset]!;

      if (presence_flag === 0) {
         return;
      }
${mw_asc}

      const data_offset = (this.z_$byte_offset + prop_schema.offset + 1 + (prop_schema.alignment - 1)) & ~(prop_schema.alignment - 1);

      const result = ${details.data_type === 'boolean'
               ? `!!this.z_$views.${details.view_name}[data_offset${shift_expr}]!`
               : `this.z_$views.${details.view_name}[data_offset${shift_expr}]!`};

${mw_br}
      return result;
   }\
`;
      } else {
         return `\
${comment_block}
   get ${prop_key_str}(): ${ts_type} {
${mw_start}
      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;
${mw_asc}

      const result = ${details.data_type === 'boolean'
               ? `!!this.z_$views.${details.view_name}[(this.z_$byte_offset + prop_schema.offset)${shift_expr}]!`
               : `this.z_$views.${details.view_name}[(this.z_$byte_offset + prop_schema.offset)${shift_expr}]!`};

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
      const setter_access = property_layout.read_only ? 'private set' : 'set';
      const is_optional = property_layout.binary_info.is_optional;
      const base_type_str = get_effective_property_type(property_layout);
      const details = PRIMITIVE_TYPE_DETAILS.get(base_type_str);

      if (!details) {
         throw new Error(`no details found for primitive type '${base_type_str}' during setter generation`);
      }

      const prop_key_str = String(property_layout.property_key);

      const shift_expr = details.shift > 0
         ? ` >> ${details.shift}`
         : '';

      const setter_param = is_optional
         ? `value?: ${details.ts_type}`
         : `value: ${details.ts_type}`;

      const mw_start = strategy.generate_middleware_from_type('generate_setter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_setter_after_safety_check', property_layout, class_name);
      const mw_ba = strategy.generate_middleware_from_type('generate_setter_before_assignment', property_layout, class_name);
      const mw_end = strategy.generate_middleware_from_type('generate_setter_end', property_layout, class_name);

      if (
         property_layout.bit_width != null
         && property_layout.bit_offset != null
      ) {
         const value_to_set = details.data_type === 'boolean' ? 'value ? 1 : 0' : 'value';
         const bit_width = property_layout.bit_width;
         const bit_offset = property_layout.bit_offset;
         const max_val = (1 << bit_width) - 1;

         let safety_check = '';

         if (details.data_type === 'integer') {
            safety_check = `\
      if (
         typeof value !== 'number'
         || value < 0
         || value > ${max_val}
      ) {
         throw new RangeError(\`value for '${prop_key_str}' (\${value}) is out of range for a ${bit_width}-bit field (0-${max_val})\`);
      }\
`;
         } else if (details.data_type === 'boolean') {
            safety_check = `\
      if (typeof value !== 'boolean') {
         throw new TypeError(\`value for '${prop_key_str}' (\${value}) must be a boolean\`);
      }\
`;
         }

         const setter_logic = `\
      const container_offset = this.z_$byte_offset + ${property_layout.offset};
      const current_container_value = this.z_$views.u32[container_offset >> 2]!;
      const value_mask = (1 << ${bit_width}) - 1;
      const cleared_container = current_container_value & ~(value_mask << ${bit_offset});
      const new_container_value = cleared_container | ((${value_to_set} & value_mask) << ${bit_offset});

      this.z_$views.u32[container_offset >> 2] = new_container_value;\
`;

         return `\
   ${setter_access} ${prop_key_str}(value: ${details.ts_type}) {
${mw_start}
      //\/ #if IS_SAFETY_ENABLED
${safety_check}
      //\/ #endif
${mw_asc}

${mw_ba}
${setter_logic}
${mw_end}
   }\
`;
      }

      const value_to_set = details.data_type === 'boolean'
         ? 'value ? 1 : 0'
         : 'value';

      if (is_optional) {
         return `\
   ${setter_access} ${prop_key_str}(${setter_param}) {
${mw_start}
      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;

      if (value == null) {
         this.z_$views.u8[this.z_$byte_offset + prop_schema.offset] = 0;
         
${mw_asc}
${mw_end}
         return;
      }
${mw_asc}

      this.z_$views.u8[this.z_$byte_offset + prop_schema.offset] = 1;
      const data_offset = (this.z_$byte_offset + prop_schema.offset + 1 + (prop_schema.alignment - 1)) & ~(prop_schema.alignment - 1);

${mw_ba}
      this.z_$views.${details.view_name}[data_offset${shift_expr}] = ${value_to_set};
${mw_end}
   }\
`;
      } else {
         let safety_check = '';

         switch (details.data_type) {
            case 'boolean': {
               safety_check = `\
      if (typeof value !== 'boolean') {
         throw new TypeError(\`value for '${prop_key_str}' (\${value}) must be a boolean for type ${base_type_str}\`);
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
         throw new RangeError(\`value for '${prop_key_str}' (\${value}) is out of range for ${base_type_str} (${min_val_str} - ${max_val_str})\`);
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
         throw new TypeError(\`value for '${prop_key_str}' (\${value}) must be a finite number for type ${base_type_str}\`);
      }\
`;

               break;
            }
         }

         return `\
   ${setter_access} ${prop_key_str}(${setter_param}) {
${mw_start}
      //\/ #if IS_SAFETY_ENABLED
${safety_check}
      //\/ #endif
${mw_asc}

      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;

${mw_ba}
      this.z_$views.${details.view_name}[(this.z_$byte_offset + prop_schema.offset)${shift_expr}] = ${value_to_set};
${mw_end}
   }\
`;
      }
   }

   get_required_imports(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): Set<string> {
      return new Set<string>();
   }

   generate_free_statement(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string | undefined {
      return;
   }

   generate_hash_statement(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string | undefined {
      const prop_key_str = String(property_layout.property_key);
      const effective_type = get_effective_property_type(property_layout);
      const details = PRIMITIVE_TYPE_DETAILS.get(effective_type)!;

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
      const fqt = strategy.resolve_fully_qualified_type(variant.type_string);

      const details = PRIMITIVE_TYPE_DETAILS.get(fqt)!;

      const shift_expr = details.shift > 0
         ? ` >> ${details.shift}`
         : '';

      const getter_call = `this.z_$views.${details.view_name}[data_offset${shift_expr}]!`;

      const final_return = details.data_type === 'boolean'
         ? `!!(${getter_call})`
         : getter_call;

      return `\
            case ${variant.tag}: {
               return ${final_return};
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
      const fqt = strategy.resolve_fully_qualified_type(variant.type_string);

      const details = PRIMITIVE_TYPE_DETAILS.get(fqt)!;
      const ts_type = details.ts_type;

      const shift_expr = details.shift > 0
         ? ` >> ${details.shift}`
         : '';

      const value_to_set = details.data_type === 'boolean'
         ? 'value ? 1 : 0'
         : 'value';

      return `\
      if (typeof value === '${ts_type}') {
         new_tag = ${variant.tag};

         if (current_tag !== new_tag) {
            free_and_clear_current();

            this.z_$views.u8[tag_offset] = new_tag;
         }

         this.z_$views.${details.view_name}[data_offset${shift_expr}] = ${value_to_set};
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
}