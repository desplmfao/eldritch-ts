'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/codegen/propgen/composites/union/index.ts
 */

import type { PropertyLayout, BinaryTypeInfo, UnionVariantMetadata, MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';
import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { sanitize_type_for_name } from '@eldritch-engine/guerrero-core/utils/schema';
import { align_offset } from '@eldritch-engine/guerrero-core/layout/calculator';
import { TypeParser, stringify_type_node } from '@eldritch-engine/guerrero-core/layout/parser';

import { PRIMITIVE_TYPE_DETAILS } from '@self/metadata';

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
         throw new Error('expects union node');
      }

      let is_optional = false;

      const non_null_variants = node.variants
         .filter(
            (v) => {
               if (v.kind === 'null') {
                  is_optional = true;

                  return false;
               }

               return true;
            }
         );

      const variants = non_null_variants
         .map(
            (v, i) => {
               const type_str = stringify_type_node(v);
               const resolved = resolver.resolve(type_str, false, undefined, context_file_path);

               return {
                  type_string: type_str,
                  tag: i + 1,
                  binary_info: resolved.binary_type_info,
                  schema: resolved.schema_layout
               };
            }
         );

      let max_size = 0;
      let max_alignment = 1;
      let has_dynamic_data = false;

      for (const v of variants) {
         max_size = Math.max(max_size, v.binary_info.size);
         max_alignment = Math.max(max_alignment, v.binary_info.alignment);

         if (v.binary_info.has_dynamic_data) {
            has_dynamic_data = true;
         }
      }

      const tag_size = 1; // u8
      const data_offset = align_offset(tag_size, max_alignment);
      const total_size = data_offset + max_size;

      return {
         size: total_size,
         alignment: max_alignment,
         is_union: true,
         is_ptr: false,
         is_dynamic: has_dynamic_data,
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
         const variant = property_layout.binary_info.variants[0]!;

         if (
            variant.binary_info.is_ptr
            || variant.binary_info.is_nested_struct
         ) {
            return !variant.binary_info.is_ptr;
         }
      }

      return true;
   }

   get_required_imports(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): Set<string> {
      const imports = new Set<string>();

      if (!property_layout.binary_info.variants) {
         return imports;
      }

      for (const variant of property_layout.binary_info.variants) {
         const propgen = this.z_$find_propgen_for_variant(strategy, variant);

         if (propgen) {
            const fqt = strategy.resolve_fully_qualified_type(variant.type_string);

            const mock_variant_layout: PropertyLayout = {
               ...property_layout,
               property_key: `${String(property_layout.property_key)}_${sanitize_type_for_name(variant.type_string)}`,
               type: fqt,
               binary_info: variant.binary_info,
            };

            for (const imp of propgen.get_required_imports(strategy, mock_variant_layout)) {
               imports.add(imp);
            }
         } else {
            const fqt = strategy.resolve_fully_qualified_type(variant.type_string);

            if (!PRIMITIVE_TYPE_DETAILS.has(fqt)) {
               imports.add(fqt);
            }
         }
      }

      return imports;
   }

   generate_private_view_field(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): string {
      let fields = '';

      if (!property_layout.binary_info.variants) {
         return fields;
      }

      const main_prop_key_str = String(property_layout.property_key);
      const generated_fields = new Set<string>();

      for (const variant of property_layout.binary_info.variants) {
         const propgen = this.z_$find_propgen_for_variant(strategy, variant);

         if (propgen?.generate_private_view_field) {
            let normalized_type_string = variant.type_string;
            let suffix = sanitize_type_for_name(normalized_type_string);
            let view_type: string;

            const type_node = new TypeParser(variant.type_string).parse();

            if (type_node.kind === 'string_literal') {
               normalized_type_string = 'str';
               suffix = 'str';

               strategy.get_or_generate_view_and_schema_for_type('str');
               view_type = strategy.get_type_name_for_codegen('DynamicString');
            } else {
               const view_info = strategy.get_or_generate_view_and_schema_for_type(variant.type_string);

               view_type = strategy.get_type_name_for_codegen(view_info.class_name);
            }

            const private_prop_name = `z_$${main_prop_key_str}_view_${suffix}`;

            if (generated_fields.has(private_prop_name)) {
               continue;
            }

            generated_fields.add(private_prop_name);

            fields += `\
   ${private_prop_name}!: ${view_type};
`;
         }
      }

      return fields;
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
      if (!property_layout.binary_info.variants) {
         return;
      }

      const main_prop_key_str = String(property_layout.property_key);
      const generated_fields = new Set<string>();

      let assignments = '';

      for (const variant of property_layout.binary_info.variants) {
         const propgen = this.z_$find_propgen_for_variant(strategy, variant);

         if (propgen?.generate_private_view_field) {
            let normalized_type_string = variant.type_string;
            let suffix = sanitize_type_for_name(normalized_type_string);
            let view_type: string;

            const type_node = new TypeParser(variant.type_string).parse();

            if (type_node.kind === 'string_literal') {
               normalized_type_string = 'str';
               suffix = 'str';

               strategy.get_or_generate_view_and_schema_for_type('str');
               view_type = strategy.get_type_name_for_codegen('DynamicString');
            } else {
               const view_info = strategy.get_or_generate_view_and_schema_for_type(variant.type_string);
               view_type = strategy.get_type_name_for_codegen(view_info.class_name);
            }

            const private_prop_name = `z_$${main_prop_key_str}_view_${suffix}`;

            if (generated_fields.has(private_prop_name)) {
               continue;
            }

            generated_fields.add(private_prop_name);

            assignments += `\
      this.${private_prop_name} = new ${view_type}(this.z_$buffer, 0, this.z_$allocator!, ${class_name}, this.z_$byte_offset, false);
`;
         }
      }

      return {
         this_assignments: assignments
      };
   }

   generate_getter(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const prop_key_str = String(property_layout.property_key);
      const variants = property_layout.binary_info.variants ?? [];
      const is_optional = property_layout.binary_info.is_optional;

      const return_types = variants.map(
         (v) => {
            const fqt = strategy.resolve_fully_qualified_type(v.type_string);

            if (PRIMITIVE_TYPE_DETAILS.has(fqt)) {
               return PRIMITIVE_TYPE_DETAILS.get(fqt)!.ts_type;
            }

            const node = new TypeParser(v.type_string).parse();

            if (node.kind === 'string_literal') {
               return `'${node.value}'`;
            }

            strategy.get_or_generate_view_and_schema_for_type(v.type_string);

            return strategy.get_type_name_for_codegen(v.type_string);
         }
      );

      if (is_optional) {
         return_types.push('undefined');
      }

      const return_type = return_types.join(' | ');

      const switch_cases = variants.map(variant => {
         const propgen = this.z_$find_propgen_for_variant(strategy, variant);

         if (propgen?.generate_union_getter_case) {
            return propgen.generate_union_getter_case(strategy, variant, property_layout, class_name);
         }

         throw new Error(`no propgen found for union variant '${variant.type_string}'`);
      }).join('\n\n');

      const mw_start = strategy.generate_middleware_from_type('generate_getter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_getter_after_safety_check', property_layout, class_name);
      const mw_br = strategy.generate_middleware_from_type('generate_getter_before_return', property_layout, class_name);

      return `\
   get ${prop_key_str}(): ${return_type} {
${mw_start}
      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;
      const tag = this.z_$views.u8[this.z_$byte_offset + prop_schema.offset]!;
      const data_offset = (this.z_$byte_offset + prop_schema.offset + 1 + (prop_schema.alignment - 1)) & ~(prop_schema.alignment - 1);

${mw_asc}
      let result;

      switch (tag) {
${switch_cases}
         default: {
            result = undefined;

            break;
         }
      }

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
      const variants = property_layout.binary_info.variants ?? [];
      const is_optional = property_layout.binary_info.is_optional;

      const setter_types = variants.map(
         (v) => {
            const fqt = strategy.resolve_fully_qualified_type(v.type_string);

            if (PRIMITIVE_TYPE_DETAILS.has(fqt)) {
               return PRIMITIVE_TYPE_DETAILS.get(fqt)!.ts_type;
            }

            const node = new TypeParser(v.type_string).parse();

            if (node.kind === 'string_literal') {
               return `'${node.value}'`;
            }

            strategy.get_or_generate_view_and_schema_for_type(v.type_string);

            return strategy.get_type_name_for_codegen(v.type_string);
         }
      );

      if (is_optional) {
         setter_types.push('undefined');
      }

      const setter_param_type = setter_types.join(' | ');

      const if_else_chain = variants
         .map(
            (variant) => {
               const propgen = this.z_$find_propgen_for_variant(strategy, variant);

               if (propgen?.generate_union_setter_case) {
                  return propgen.generate_union_setter_case(strategy, variant, property_layout, class_name)?.trim();
               }

               return `// error: no propgen for variant '${variant.type_string}'`;
            }
         ).join(' else ');

      const free_logic_cases = variants
         .filter(v => v.binary_info.has_dynamic_data)
         .map(
            (variant) => {
               const propgen = this.z_$find_propgen_for_variant(strategy, variant);

               return propgen?.generate_union_free_case?.(strategy, variant, property_layout) ?? `// error: no free case generator for ${variant.type_string}`;
            }
         )
         .join('\n\n')
         .trimEnd();

      const mw_start = strategy.generate_middleware_from_type('generate_setter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_setter_after_safety_check', property_layout, class_name);
      const mw_ba = strategy.generate_middleware_from_type('generate_setter_before_assignment', property_layout, class_name);
      const mw_end = strategy.generate_middleware_from_type('generate_setter_end', property_layout, class_name);

      return `\
   ${setter_access} ${prop_key_str}(value: ${setter_param_type}) {
${mw_start}
      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;
      const tag_offset = this.z_$byte_offset + prop_schema.offset;
      const data_offset = (tag_offset + 1 + (prop_schema.alignment - 1)) & ~(prop_schema.alignment - 1);
      const data_size = prop_schema.size - (data_offset - tag_offset);
      const current_tag = this.z_$views.u8[tag_offset]!;
      
      const ${prop_key_str}_data_offset = data_offset;

      const free_and_clear_current = () => {
         switch (current_tag) {
${free_logic_cases}
         }

         new Uint8Array(this.z_$buffer, data_offset, data_size).fill(0);
      };

      if (value == null) {
         if (current_tag !== 0) {
            free_and_clear_current();

            this.z_$views.u8[tag_offset] = 0;
         }
${mw_asc}
${mw_end}
         return;
      }
${mw_asc}

      let new_tag = 0;

${mw_ba}
${if_else_chain}
${mw_end}
   }\
`;
   }

   generate_free_statement(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string | undefined {
      if (!property_layout.binary_info.has_dynamic_data) {
         return;
      }

      const prop_key_str = String(property_layout.property_key);
      const variants = (property_layout.binary_info.variants ?? []).filter(v => v.binary_info.has_dynamic_data);

      if (variants.length === 0) {
         return;
      }

      const cases = variants
         .map(
            (variant) => {
               const propgen = this.z_$find_propgen_for_variant(strategy, variant);

               if (propgen?.generate_union_free_case) {
                  return propgen.generate_union_free_case(strategy, variant, property_layout);
               }

               return `// error: no free case generator for ${variant.type_string}`;
            }
         )
         .join('\n')
         .trimEnd();

      return `\
      const ${prop_key_str}_prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;
      const ${prop_key_str}_tag = this.z_$views.u8[this.z_$byte_offset + ${prop_key_str}_prop_schema.offset]!;
      const ${prop_key_str}_data_offset = (this.z_$byte_offset + ${prop_key_str}_prop_schema.offset + 1 + (${prop_key_str}_prop_schema.alignment - 1)) & ~(${prop_key_str}_prop_schema.alignment - 1);

      switch (${prop_key_str}_tag) {
${cases}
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

      if (property_layout.use_deep_equality) {
         return `\
      hash = (Math.imul(31, hash) + (this.${prop_key_str}?.z_$hash?.() ?? 0)) | 0;\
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

      if (property_layout.use_deep_equality) {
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
      const data_offset_expr = `(this.z_$byte_offset + prop_schema.offset + 1 + (prop_schema.alignment - 1)) & ~(prop_schema.alignment - 1)`;

      return `\
            case ${variant.tag}: {
               this.${private_prop_name}.z_$byte_offset = ${data_offset_expr};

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

      const type_node = new TypeParser(variant.type_string).parse();
      let view_class_name: string;

      if (type_node.kind === 'string_literal') {
         const view_type_info = strategy.get_or_generate_view_and_schema_for_type('str');
         view_class_name = strategy.get_type_name_for_codegen(view_type_info.class_name);
      } else {
         const view_type_info = strategy.get_or_generate_view_and_schema_for_type(variant.type_string);
         view_class_name = strategy.get_type_name_for_codegen(view_type_info.class_name);
      }

      return `\
      if (value instanceof ${view_class_name}) {
         new_tag = ${variant.tag};

         if (current_tag !== new_tag) {
            free_and_clear_current();

            this.z_$views.u8[tag_offset] = new_tag;
         }

         // might type error
         this.${prop_key_str}.z_$copy_from(value);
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
               this.${private_prop_name}.z_$byte_offset = ${prop_key_str}_data_offset;
               this.${private_prop_name}?.free?.();

               break;
            }`;
   }

   z_$find_propgen_for_variant(
      strategy: ICodegenStrategy,
      //
      variant: UnionVariantMetadata
   ): IPropertyCodegen | undefined {
      const fqt = strategy.resolve_fully_qualified_type(variant.type_string);

      const mock_prop_layout: PropertyLayout = {
         property_key: '',
         order: 0,
         type: fqt,
         offset: 0,
         size: 0,
         alignment: 0,
         start_line: 0,
         start_column: 0,
         start_offset: 0,
         end_line: 0,
         end_column: 0,
         end_offset: 0,
         binary_info: variant.binary_info,
      };

      return strategy.propgens.find((p) => p.can_handle(strategy, mock_prop_layout));
   }
}