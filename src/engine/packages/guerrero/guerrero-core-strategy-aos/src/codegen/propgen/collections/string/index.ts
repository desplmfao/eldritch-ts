'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/codegen/propgen/collections/string/index.ts
 */

import type { PropertyLayout, SchemaLayout, UnionVariantMetadata, BinaryTypeInfo, MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { generate_schema_layout_code, sanitize_type_for_name } from '@eldritch-engine/guerrero-core/utils/schema';
import { POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { get_effective_property_type } from '@eldritch-engine/guerrero-core/codegen/utils';
import { TypeParser } from '@eldritch-engine/guerrero-core/layout/parser';

export class DynamicStringPropgen implements IPropertyCodegen {
   can_handle_type_node(
      strategy: ICodegenStrategy,
      //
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
      //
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
      //
      property_layout: PropertyLayout
   ): boolean {
      const type = get_effective_property_type(property_layout);
      const node = new TypeParser(type).parse();

      return this.can_handle_type_node(strategy, node);
   }

   get_required_imports(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): Set<string> {
      const imports = new Set(['hash_djb2']);

      if (property_layout.encoding === 'ascii') {
         imports.add('DynamicStringAscii');
      } else {
         imports.add('DynamicString');
      }

      return imports;
   }

   generate_private_view_field(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): string {
      const prop_key_str = String(property_layout.property_key);
      const private_prop_name = `z_$${prop_key_str}_view`;

      const type_name = property_layout.encoding === 'ascii'
         ? 'DynamicStringAscii'
         : 'DynamicString';

      return `\
   ${private_prop_name}!: ${type_name};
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

      const type_name = property_layout.encoding === 'ascii'
         ? 'DynamicStringAscii'
         : 'DynamicString';

      return {
         this_assignments: `\
      this.${private_prop_name} = new ${type_name}(
         this.z_$buffer,
         0,
         this.z_$allocator!,
         //
         ${class_name},
         this.z_$byte_offset,
         //
         false
      );
`
      };
   }

   can_handle_as_standalone(
      type_node: TypeNode
   ): boolean {
      return type_node.kind === 'identifier'
         && type_node.name === 'str';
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
         'DynamicString',
         'SchemaLayout',
         'POINTER_SIZE'
      ]);

      const schema: SchemaLayout = {
         class_name: class_name,
         total_size: POINTER_SIZE,
         alignment: POINTER_SIZE,
         has_dynamic_data: true,
         properties: [] // strings are opaque pointers
      };

      const code = `\
export class ${class_name} extends DynamicString {
   static readonly z_$schema: SchemaLayout = ${generate_schema_layout_code(strategy, schema)};
}
`;

      return {
         code,
         imports,
         schema,
         internal_dependencies: new Set()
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
      const is_optional = property_layout.binary_info.is_optional;

      const effective_type = get_effective_property_type(property_layout);
      const type_node = new TypeParser(effective_type).parse();

      let return_type = 'string';

      if (type_node.kind === 'string_literal') {
         return_type = `'${type_node.value}'`;
      }

      if (is_optional) {
         return_type += ' | undefined';
      }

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

      const optional_check = is_optional
         ? `\n\n\
      if (this.${private_prop_name}.z_$control_block_ptr === NULLPTR) {
         return;
      }\n\n\
`
         : '';

      return `\
${comment_block}
   get ${prop_key_str}(): ${return_type} {
${mw_start}
      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;

      this.${private_prop_name}.z_$byte_offset = this.z_$byte_offset + prop_schema.offset;
${mw_asc}
${optional_check}
${mw_br}
      // @ts-expect-error - cast string to literal type
      return this.${private_prop_name}.value;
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
      const private_prop_name = `z_$${prop_key_str}_view`;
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

      const setter_param = is_optional
         ? `value?: ${value_type}`
         : `value: ${value_type}`;

      const mw_start = strategy.generate_middleware_from_type('generate_setter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_setter_after_safety_check', property_layout, class_name);
      const mw_ba = strategy.generate_middleware_from_type('generate_setter_before_assignment', property_layout, class_name);
      const mw_end = strategy.generate_middleware_from_type('generate_setter_end', property_layout, class_name);

      const optional_logic = is_optional
         ? `\n\n\
      if (value == null) {
         this.${private_prop_name}.free();
         
         ${mw_ba}
         ${mw_end}
         return;
      } else {
         ${mw_asc}
         ${mw_ba}
         this.${private_prop_name}.value = value;
      }\
`
         : `\n\n\
      ${mw_asc}
      ${mw_ba}
      this.${private_prop_name}.value = value;\
`;

      return `\
   ${setter_access} ${prop_key_str}(${setter_param}) {
${mw_start}
${literal_check}
      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;

      this.${private_prop_name}.z_$byte_offset = this.z_$byte_offset + prop_schema.offset;
${optional_logic}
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
      const prop_key_str = String(property_layout.property_key);
      const private_prop_name = `z_$${prop_key_str}_view`;

      return `\
      this.${private_prop_name}.z_$byte_offset = this.z_$byte_offset + ${class_name}.z_$schema.properties[${property_layout.order}]!.offset;
      this.${private_prop_name}?.free?.();\
`;
   }

   generate_pointer_accessors(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const prop_key_str = String(property_layout.property_key);
      const private_prop_name = `z_$${prop_key_str}_view`;
      const ptr_prop_key = `${prop_key_str}_ptr`;

      return `\
   /** @internal */
   get ${ptr_prop_key}(): Pointer {
      return this.${private_prop_name}!.z_$control_block_ptr;
   }

   /** @internal */
   set ${ptr_prop_key}(ptr: Pointer) {
      this.${private_prop_name}!.z_$control_block_ptr = ptr;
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
      hash = (Math.imul(31, hash) + hash_djb2(this.${prop_key_str} ?? '')) | 0;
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
      if (this.${prop_key_str} !== other.${prop_key_str}) {
         return false;
      }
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

      const type_node = new TypeParser(variant.type_string).parse();

      const suffix = type_node.kind === 'string_literal'
         ? 'str'
         : sanitize_type_for_name(variant.type_string);

      const private_prop_name = `z_$${prop_key_str}_view_${suffix}`;

      return `\
            case ${variant.tag}: {
               this.${private_prop_name}.z_$byte_offset = data_offset;

               return this.${private_prop_name}.value;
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

      const suffix = type_node.kind === 'string_literal'
         ? 'str'
         : sanitize_type_for_name(variant.type_string);

      const private_prop_name = `z_$${prop_key_str}_view_${suffix}`;

      let condition = `typeof value === 'string'`;

      if (type_node.kind === 'string_literal') {
         condition = `value === '${type_node.value}'`;
      }

      return `\
      if (${condition}) {
         new_tag = ${variant.tag};

         if (current_tag !== new_tag) {
            free_and_clear_current();

            this.z_$views.u8[tag_offset] = new_tag;
         }

         this.${private_prop_name}.z_$byte_offset = data_offset;
         this.${private_prop_name}.value = value;
      }\
`;
   }

   generate_union_free_case(
      strategy: ICodegenStrategy,
      //
      variant: UnionVariantMetadata,
      property_layout: PropertyLayout
   ): string | undefined {
      const prop_key_str = String(property_layout.property_key);

      const type_node = new TypeParser(variant.type_string).parse();

      const suffix = type_node.kind === 'string_literal'
         ? 'str'
         : sanitize_type_for_name(variant.type_string);

      const private_prop_name = `z_$${prop_key_str}_view_${suffix}`;

      return `\
            case ${variant.tag}: {
               this.${private_prop_name}.z_$byte_offset = ${prop_key_str}_data_offset;
               this.${private_prop_name}.free?.();

               break;
            }\
`;
   }
}