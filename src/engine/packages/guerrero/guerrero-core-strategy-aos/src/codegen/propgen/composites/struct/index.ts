'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/codegen/propgen/composites/struct/index.ts
 */

import type { PropertyLayout, UnionVariantMetadata, BinaryTypeInfo, MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { sanitize_type_for_name } from '@eldritch-engine/guerrero-core/utils/schema';
import { get_effective_property_type } from '@eldritch-engine/guerrero-core/codegen/utils';
import { stringify_type_node } from '@eldritch-engine/guerrero-core/layout/parser';

export class StructPropgen implements IPropertyCodegen {
   can_handle_type_node(
      strategy: ICodegenStrategy,
      //
      node: TypeNode,
      context_file_path?: string
   ): boolean {
      if (node.kind !== 'identifier') {
         return false;
      }

      if (node.name.startsWith('___intr_')) {
         return false;
      }

      if (node.name === 'Struct') {
         return true;
      }

      const meta = strategy.registry.get_class_metadata(
         node.name,
         node.path,
         context_file_path ?? strategy.current_file_path
      );

      // should this be using is_reflectable?
      return !!meta
         && meta.definition_type === 'struct';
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

      if (node.name === 'Struct') {
         return {
            size: 0,
            alignment: 1,
            is_nested_struct: true,
            has_dynamic_data: false
         };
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

      strategy.get_or_generate_view_and_schema_for_type(type_name);

      return new Set([type_name]);
   }

   generate_private_view_field(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): string {
      const prop_key_str = String(property_layout.property_key);
      const private_prop_name = `z_$${prop_key_str}_view`;

      const effective_type = get_effective_property_type(property_layout);
      const view_type_info = strategy.get_or_generate_view_and_schema_for_type(effective_type);
      const struct_type_name = strategy.get_type_name_for_codegen(view_type_info.class_name);

      return `\
   ${private_prop_name}!: ${struct_type_name};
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
      const prop_key_str = String(property_layout.property_key);
      const private_prop_name = `z_$${prop_key_str}_view`;

      const original_struct_type_name = get_effective_property_type(property_layout);
      const view_info = strategy.get_or_generate_view_and_schema_for_type(original_struct_type_name);
      const constructor_name = strategy.get_type_name_for_codegen(view_info.class_name);

      return {
         this_assignments: `\
      this.${private_prop_name} = new ${constructor_name}(
         this.z_$buffer,
         0,
         this.z_$allocator,
         //
         ${class_name},
         this.z_$byte_offset,
         //
         false
      );
`
      };
   }

   generate_getter(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const prop_key_str = String(property_layout.property_key);
      const private_prop_name = `z_$${prop_key_str}_view`;

      const original_struct_type_name = get_effective_property_type(property_layout);

      const view_info = strategy.get_or_generate_view_and_schema_for_type(original_struct_type_name);
      const constructor_name = strategy.get_type_name_for_codegen(view_info.class_name);
      const struct_type_name = constructor_name;

      const is_optional = property_layout.binary_info.is_optional;
      const return_type = is_optional ? `${struct_type_name} | undefined` : struct_type_name;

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

      if (is_optional) {
         return `\
${comment_block}
   get ${prop_key_str}(): ${return_type} {
${mw_start}
      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;
      const presence_flag = this.z_$views.u8[this.z_$byte_offset + prop_schema.offset]!;

      if (presence_flag === 0) {
         return;
      }
${mw_asc}
      const data_offset = (this.z_$byte_offset + prop_schema.offset + 1 + (prop_schema.alignment - 1)) & ~(prop_schema.alignment - 1);

      this.${private_prop_name}.z_$byte_offset = data_offset;

${mw_br}
      return this.${private_prop_name};
   }\
`;
      } else {
         return `\
${comment_block}
   get ${prop_key_str}(): ${return_type} {
${mw_start}
${mw_asc}
      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;
      const data_offset = this.z_$byte_offset + prop_schema.offset;

      this.${private_prop_name}.z_$byte_offset = data_offset;
${mw_br}
      return this.${private_prop_name};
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
      const prop_key_str = String(property_layout.property_key);
      const private_prop_name = `z_$${prop_key_str}_view`;

      const original_struct_type_name = get_effective_property_type(property_layout);

      const view_info = strategy.get_or_generate_view_and_schema_for_type(original_struct_type_name);
      const constructor_name = strategy.get_type_name_for_codegen(view_info.class_name);
      const struct_type_name = constructor_name;
      const is_optional = property_layout.binary_info.is_optional;

      const setter_param = is_optional ? `value?: ${struct_type_name}` : `value: ${struct_type_name}`;

      const mw_start = strategy.generate_middleware_from_type('generate_setter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_setter_after_safety_check', property_layout, class_name);
      const mw_ba = strategy.generate_middleware_from_type('generate_setter_before_assignment', property_layout, class_name);
      const mw_end = strategy.generate_middleware_from_type('generate_setter_end', property_layout, class_name);

      if (is_optional) {
         const free_statement = property_layout.binary_info.has_dynamic_data
            ? `\
         dest.free?.();\
`
            : '';

         return `\
   ${setter_access} ${prop_key_str}(${setter_param}) {
${mw_start}
      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;
      const data_offset = (this.z_$byte_offset + prop_schema.offset + 1 + (prop_schema.alignment - 1)) & ~(prop_schema.alignment - 1);

      this.${private_prop_name}.z_$byte_offset = data_offset;

      const dest = this.${private_prop_name};
      const current_tag = this.z_$views.u8[this.z_$byte_offset + prop_schema.offset]!;

      if (value == null) {
         if (current_tag !== 0) {
            ${free_statement}
            this.z_$views.u8[this.z_$byte_offset + prop_schema.offset] = 0;
         }
${mw_asc}
${mw_end}
         return;
      }
${mw_asc}

      this.z_$views.u8[this.z_$byte_offset + prop_schema.offset] = 1;

${mw_ba}
      dest.z_$copy_from(value as ${struct_type_name});
${mw_end}
   }\
`;
      } else {
         return `\
   ${setter_access} ${prop_key_str}(${setter_param}) {
${mw_start}
      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;
      const data_offset = this.z_$byte_offset + prop_schema.offset;

      this.${private_prop_name}.z_$byte_offset = data_offset;

      const dest = this.${private_prop_name};
${mw_asc}

${mw_ba}
      dest.z_$copy_from(value);
${mw_end}
   }\
`;
      }
   }

   generate_free_statement(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): string | undefined {
      if (!property_layout.binary_info.has_dynamic_data) {
         return;
      }

      const prop_key_str = String(property_layout.property_key);
      const private_prop_name = `z_$${prop_key_str}_view`;

      return `\
      this.${private_prop_name}?.free?.();\
`;
   }

   generate_hash_statement(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string | undefined {
      const prop_key_str = String(property_layout.property_key);

      if (property_layout.use_deep_equality) {
         return `\
      hash = (Math.imul(31, hash) + (this.${prop_key_str}?.z_$hash())) | 0;
`;
      }

      return;
   }

   generate_equals_statement(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string | undefined {
      const prop_key_str = String(property_layout.property_key);
      const is_optional = property_layout.binary_info.is_optional;

      let code = '';

      if (is_optional) {
         code = `\
      if ((this.${prop_key_str} == null) !== (other.${prop_key_str} == null)) {
         return false;
      }

      if (
         this.${prop_key_str}
         && !this.${prop_key_str}.z_$equals(other.${prop_key_str}!)
      ) {
         return false;
      }\
`;
      } else {
         code = `\
      if (!this.${prop_key_str}.z_$equals(other.${prop_key_str})) {
         return false;
      }\
`;
      }

      if (property_layout.use_deep_equality) {
         return `\
${code}
`;
      }

      return;
   }

   generate_union_getter_case(
      strategy: ICodegenStrategy,
      //
      variant: UnionVariantMetadata,
      property_layout: PropertyLayout,
      class_name: string
   ): string | undefined {
      const prop_key_str = String(property_layout.property_key);
      const private_prop_name = `z_$${prop_key_str}_view_${sanitize_type_for_name(variant.type_string)}`;

      return `\
            case ${variant.tag}: {
               this.${private_prop_name}.z_$byte_offset = data_offset;

               return this.${private_prop_name};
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
      const prop_key_str = String(property_layout.property_key);
      const private_prop_name = `z_$${prop_key_str}_view_${sanitize_type_for_name(variant.type_string)}`;

      const view_info = strategy.get_or_generate_view_and_schema_for_type(variant.type_string);
      const struct_type_name_aliased = strategy.get_type_name_for_codegen(view_info.class_name);

      return `\
      if (value instanceof ${struct_type_name_aliased}) {
         new_tag = ${variant.tag};

         if (current_tag !== new_tag) {
            free_and_clear_current();

            this.z_$views.u8[tag_offset] = new_tag;
         }

         this.${private_prop_name}!.z_$copy_from(value);
      }\
`;
   }

   generate_union_free_case(
      strategy: ICodegenStrategy,
      //
      variant: UnionVariantMetadata,
      property_layout: PropertyLayout
   ): string | undefined {
      if (!variant.binary_info.has_dynamic_data) {
         return `case ${variant.tag}: break;`;
      }

      const prop_key_str = String(property_layout.property_key);
      const private_prop_name = `z_$${prop_key_str}_view_${sanitize_type_for_name(variant.type_string)}`;

      return `\
            case ${variant.tag}: {
               this.${private_prop_name}?.free?.();

               break;
            }\
`;
   }

   generate_schema_property_extension(
      strategy: ICodegenStrategy,
      //
      layout: PropertyLayout,
      class_name: string
   ): string | undefined {
      const effective_type = get_effective_property_type(layout);
      const view_info = strategy.get_or_generate_view_and_schema_for_type(effective_type);
      const type_name = strategy.get_type_name_for_codegen(view_info.class_name);

      return `get_struct_schema: () => ${type_name}.z_$schema,`;
   }
}