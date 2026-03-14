'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/codegen/propgen/collections/blob/index.ts
 */

import type { PropertyLayout, SchemaLayout, UnionVariantMetadata, BinaryTypeInfo, MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { generate_schema_layout_code, sanitize_type_for_name } from '@eldritch-engine/guerrero-core/utils/schema';
import { POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';
import { get_effective_property_type } from '@eldritch-engine/guerrero-core/codegen/utils';
import { TypeParser, stringify_type_node } from '@eldritch-engine/guerrero-core/layout/parser';

import { PRIMITIVE_TYPE_DETAILS } from '@self/metadata';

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
      //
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
      const type_str = get_effective_property_type(property_layout);
      const view_info = strategy.get_or_generate_view_and_schema_for_type(type_str);
      const view_type = strategy.get_type_name_for_codegen(view_info.class_name);

      return new Set([
         'DynamicBlob',
         //
         view_type
      ]);
   }

   generate_private_view_field(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): string {
      const prop_key_str = String(property_layout.property_key);
      const private_prop_name = `z_$${prop_key_str}_view`;

      const type_str = get_effective_property_type(property_layout);
      const view_info = strategy.get_or_generate_view_and_schema_for_type(type_str);
      const view_type = strategy.get_type_name_for_codegen(view_info.class_name);

      return `
   ${private_prop_name}!: ${view_type};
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

      const effective_type = get_effective_property_type(property_layout);
      const view_type_info = strategy.get_or_generate_view_and_schema_for_type(effective_type);
      const view_type_name = strategy.get_type_name_for_codegen(view_type_info.class_name);

      return {
         this_assignments: `\
      this.${private_prop_name} = new ${view_type_name}(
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
      return (
         type_node.kind === 'identifier'
         && type_node.name === 'blob'
      )
         || (
            type_node.kind === 'generic'
            && type_node.name === 'blob'
         );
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
         'DynamicBlob',
         'SchemaLayout',
         'POINTER_SIZE',
         'IAllocator',
         'IView',
         'IViewConstructor',
         'Pointer',
         'IGuerreroBlob'
      ]);

      const schema: SchemaLayout = {
         class_name: class_name,
         total_size: POINTER_SIZE,
         alignment: POINTER_SIZE,
         has_dynamic_data: true,
         properties: []
      };

      let array_ctor = 'Uint8Array';
      let element_type_str = 'u8';

      if (
         type_node.kind === 'generic'
         && type_node.type_arguments.length > 0
      ) {
         const type_arg = type_node.type_arguments[0]!;
         element_type_str = stringify_type_node(type_arg);

         array_ctor = this.z_$get_typed_array_ctor(element_type_str);
      }

      imports.add(element_type_str);

      const code = `\
export class ${class_name} extends DynamicBlob<${array_ctor}> implements IGuerreroBlob<${element_type_str}> {
   static readonly z_$schema: SchemaLayout = ${generate_schema_layout_code(strategy, schema)};

   constructor(
      buffer: ArrayBufferLike,
      byte_offset: Pointer,
      allocator: IAllocator,
      //
      owner_constructor: IViewConstructor<IView> | undefined,
      owner_allocation_ptr: Pointer | undefined,
      //
      is_new_instance: boolean,
      //
      ...args: unknown[]
   ) {
      super(
         buffer,
         byte_offset,
         allocator,
         //
         owner_constructor,
         owner_allocation_ptr,
         //
         is_new_instance,
         //
         ${array_ctor},
         //
         ...args
      );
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
      const view_info = strategy.get_or_generate_view_and_schema_for_type(effective_type);
      const view_type = strategy.get_type_name_for_codegen(view_info.class_name);

      const return_type = is_optional
         ? `${view_type} | undefined`
         : view_type;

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
         ? `
      if (this.${private_prop_name}.z_$control_block_ptr === NULLPTR) {
         return;
      }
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
      return this.${private_prop_name};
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
      const view_info = strategy.get_or_generate_view_and_schema_for_type(effective_type);
      const view_type = strategy.get_type_name_for_codegen(view_info.class_name);

      const type_node = new TypeParser(effective_type).parse();

      let array_ctor = 'Uint8Array';

      if (
         type_node.kind === 'generic'
         && type_node.name === 'blob'
         && type_node.type_arguments.length > 0
      ) {
         const type_arg = type_node.type_arguments[0]!;
         const type_str = stringify_type_node(type_arg);

         array_ctor = this.z_$get_typed_array_ctor(type_str);
      }

      const setter_param = is_optional
         ? `value?: ${array_ctor} | ArrayLike<number> | ArrayBufferLike | ${view_type}`
         : `value: ${array_ctor} | ArrayLike<number> | ArrayBufferLike | ${view_type}`;

      const mw_start = strategy.generate_middleware_from_type('generate_setter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_setter_after_safety_check', property_layout, class_name);
      const mw_ba = strategy.generate_middleware_from_type('generate_setter_before_assignment', property_layout, class_name);
      const mw_end = strategy.generate_middleware_from_type('generate_setter_end', property_layout, class_name);

      const optional_logic = is_optional
         ? `
      if (value == null) {
         dest.free();
         
${mw_ba}
${mw_end}
         return;
      } else {
${mw_asc}
${mw_ba}

         dest.z_$copy_from(value);
      }
`
         : `
${mw_asc}
${mw_ba}
      dest.z_$copy_from(value);
`;

      return `\
   ${setter_access} ${prop_key_str}(${setter_param}) {
${mw_start}
      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;

      this.${private_prop_name}.z_$byte_offset = this.z_$byte_offset + prop_schema.offset;

      const dest = this.${private_prop_name};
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
      const type_node = new TypeParser(variant.type_string).parse();

      let array_ctor = 'Uint8Array';

      if (
         type_node.kind === 'generic'
         && type_node.name === 'blob'
         && type_node.type_arguments.length > 0
      ) {
         const type_arg = type_node.type_arguments[0]!;
         const type_str = stringify_type_node(type_arg);

         array_ctor = this.z_$get_typed_array_ctor(type_str);
      }

      return `\
      if (
         value instanceof ${array_ctor}
         || value instanceof ArrayBuffer
         || value instanceof SharedArrayBuffer
         || value instanceof DynamicBlob
      ) {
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
      const prop_key_str = String(property_layout.property_key);
      const private_prop_name = `z_$${prop_key_str}_view_${sanitize_type_for_name(variant.type_string)}`;

      return `\
            case ${variant.tag}: {
               this.${private_prop_name}.z_$byte_offset = ${prop_key_str}_data_offset;
               this.${private_prop_name}.free?.();

               break;
            }\
`;
   }


   z_$get_typed_array_ctor(
      type_str: string
   ): string {
      const details = PRIMITIVE_TYPE_DETAILS.get(type_str);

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