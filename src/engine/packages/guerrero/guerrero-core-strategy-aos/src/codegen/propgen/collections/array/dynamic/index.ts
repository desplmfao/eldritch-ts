'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/codegen/propgen/collections/array/dynamic/index.ts
 */

import type { PropertyLayout, SchemaLayout, UnionVariantMetadata, BinaryTypeInfo, MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { GenericTypeNode, TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';
import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { TypeParser, stringify_type_node } from '@eldritch-engine/guerrero-core/layout/parser';
import { generate_schema_layout_code, sanitize_type_for_name } from '@eldritch-engine/guerrero-core/utils/schema';
import { POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';
import { get_effective_property_type } from '@eldritch-engine/guerrero-core/codegen/utils';

import { PRIMITIVE_TYPE_DETAILS, PRIMITIVE_TYPES } from '@self/metadata';

export class DynamicArrayPropgen implements IPropertyCodegen {
   can_handle_type_node(
      strategy: ICodegenStrategy,
      //
      node: TypeNode
   ): boolean {
      if (node.kind === 'array') {
         return true;
      }

      if (
         node.kind === 'generic'
         && node.name === 'arr'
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
      let element_type_node: TypeNode;

      if (node.kind === 'array') {
         element_type_node = node.element_type;
      } else if (node.kind === 'generic') {
         if (node.type_arguments.length !== 1) {
            throw new Error(`arr expects exactly 1 argument (type), got ${node.type_arguments.length}`);
         }

         element_type_node = node.type_arguments[0]!;
      } else {
         throw new Error(`called with invalid node kind: ${node.kind}`);
      }

      const element_type_str = stringify_type_node(element_type_node);
      const resolved_element = resolver.resolve(element_type_str, false, undefined, context_file_path);
      const element_info = resolved_element.binary_type_info;

      let element_schema: SchemaLayout;

      const element_view_info = strategy.get_or_generate_view_and_schema_for_type(element_type_str, context_file_path);

      if (element_view_info) {
         element_schema = element_view_info.schema;
      } else {
         let class_name_for_schema = resolved_element.canonical_string;

         element_schema = resolved_element.schema_layout ?? {
            class_name: class_name_for_schema,
            total_size: element_info.size,
            alignment: element_info.alignment,
            has_dynamic_data: element_info.has_dynamic_data ?? false,
            properties: []
         };
      }

      return {
         size: POINTER_SIZE,
         alignment: POINTER_SIZE,
         is_dynamic: true,
         has_dynamic_data: true,
         is_ptr: true,
         element_type: element_type_str,
         element_schema: element_schema
      };
   }

   can_handle(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): boolean {
      const type_to_check = get_effective_property_type(property_layout);
      const type_to_check_parsed = new TypeParser(type_to_check).parse();

      return (property_layout.binary_info.is_dynamic ?? false)
         && this.can_handle_type_node(strategy, type_to_check_parsed);
   }

   get_required_imports(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): Set<string> {
      const type_to_check = get_effective_property_type(property_layout);
      const type_node = new TypeParser(type_to_check).parse();

      let element_type_str: string;
      let element_type_node: TypeNode;

      if (type_node.kind === 'array') {
         element_type_node = type_node.element_type;
      } else if (type_node.kind === 'generic') {
         element_type_node = type_node.type_arguments[0]!;
      } else {
         element_type_str = property_layout.binary_info.element_type!;
         element_type_node = new TypeParser(element_type_str).parse();
      }

      element_type_str = stringify_type_node(element_type_node);

      const imports = new Set<string>();

      imports.add('POINTER_SIZE');
      imports.add('IGuerreroArray');
      imports.add('IViewConstructor');
      imports.add('TlsfAllocator');
      imports.add('DynamicArray');

      const element_info = strategy.resolver.resolve(element_type_str, false, undefined, strategy.current_file_path).binary_type_info;

      const is_ref = element_info.is_ptr
         && !element_info.has_dynamic_data;

      const resolved_element_name = strategy.resolve_fully_qualified_type(element_type_str);
      const element_meta = strategy.registry.get_class_metadata(resolved_element_name, undefined, strategy.current_file_path);
      const is_enum = element_meta?.definition_type === 'enum';
      const is_abstract = element_meta?.is_abstract ?? false;

      if (is_ref) {
         const target_type_str = element_info.element_type!;
         const view_info = strategy.get_or_generate_view_and_schema_for_type(element_type_str, strategy.current_file_path);

         imports.add(strategy.get_type_name_for_codegen(view_info.class_name));

         if (!PRIMITIVE_TYPES.has(target_type_str)) {
            imports.add(target_type_str);
         }
      } else if (resolved_element_name === 'str') {
         imports.add('DynamicArrayString');
      } else if (
         PRIMITIVE_TYPES.has(resolved_element_name)
         || is_enum
      ) {
         imports.add('DynamicArrayPrimitive');
         imports.add('PrimitiveView');

         if (is_enum) {
            imports.add(element_type_str);
         }
      } else if (is_abstract) {
         imports.add('DynamicArrayAbstract');
         imports.add(element_type_str);

         const registry_name = strategy.get_abstract_registry_var_name(resolved_element_name);
         const registry_getter_name = `get_${registry_name}`;

         imports.add(registry_getter_name);
         strategy.current_file_internal_imports?.add(registry_getter_name);
      } else {
         imports.add('DynamicArrayOf');

         const view_info = strategy.get_or_generate_view_and_schema_for_type(element_type_str);
         imports.add(strategy.get_type_name_for_codegen(view_info.class_name));

         if (element_type_node.kind === 'identifier') {
            imports.add(element_type_node.name);
         }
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

      const effective_type = get_effective_property_type(property_layout);
      const view_type_info = strategy.get_or_generate_view_and_schema_for_type(effective_type);
      const view_type_name = strategy.get_type_name_for_codegen(view_type_info.class_name);

      return `\
   ${private_prop_name}!: ${view_type_name};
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

   generate_schema_property_extension(
      strategy: ICodegenStrategy,
      //
      layout: PropertyLayout,
      class_name: string
   ): string | undefined {
      const type_node = new TypeParser(get_effective_property_type(layout)).parse();

      let element_type_str: string;

      if (type_node.kind === 'array') {
         element_type_str = stringify_type_node(type_node.element_type);
      } else if (type_node.kind === 'generic') {
         element_type_str = stringify_type_node(type_node.type_arguments[0]!);
      } else {
         return;
      }

      const resolved = strategy.resolver.resolve(element_type_str, false, undefined, strategy.current_file_path);

      if (!resolved.binary_type_info.is_abstract_type) {
         return;
      }

      const registry_name = strategy.get_abstract_registry_var_name(element_type_str);
      const registry_getter_name = `get_${registry_name}`;

      strategy.current_file_internal_imports?.add(registry_getter_name);

      return `\
resolve_abstract_type: (type_id: number) => {
   const registry = ${registry_getter_name}();
   const entry = registry[type_id];

   const ctor = typeof entry === 'function'
      ? entry()
      : entry;

   return ctor?.z_$schema;
},\
`;
   }

   can_handle_as_standalone(
      type_node: TypeNode
   ): boolean {
      return type_node.kind === 'array'
         || (
            type_node.kind === 'generic'
            && type_node.name === 'arr'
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
      let element_type_node: TypeNode;

      if (type_node.kind === 'array') {
         element_type_node = type_node.element_type;
      } else {
         element_type_node = (type_node as GenericTypeNode).type_arguments[0]!;
      }

      const element_type_str = stringify_type_node(element_type_node);

      const imports = new Set<string>([
         'SchemaLayout',
         'POINTER_SIZE',
         'IViewConstructor',
         'Pointer',
         'TlsfAllocator',
         'IView',
         'IAllocator'
      ]);

      const internal_dependencies = new Set<string>();

      const element_info = strategy.resolver.resolve(element_type_str, false, undefined, strategy.current_file_path).binary_type_info;
      const element_schema_info = strategy.get_or_generate_view_and_schema_for_type(element_type_str, strategy.current_file_path);
      const element_schema = element_schema_info.schema;

      if (element_schema.class_name?.startsWith('___intr_View_')) {
         internal_dependencies.add(element_schema.class_name);
      }

      const schema_layout: SchemaLayout = {
         class_name: class_name,
         total_size: POINTER_SIZE,
         alignment: POINTER_SIZE,
         has_dynamic_data: true,
         properties: [
            {
               property_key: 'elements',
               order: 0,
               type: element_type_str,
               offset: 0,
               size: 0,
               alignment: 0,
               start_line: 0,
               start_column: 0,
               start_offset: 0,
               end_line: 0,
               end_column: 0,
               end_offset: 0,
               binary_info: {
                  size: POINTER_SIZE,
                  alignment: POINTER_SIZE,
                  element_type: element_type_str,
                  element_schema: element_schema,
                  is_dynamic: true,
                  has_dynamic_data: true
               }
            }
         ]
      };

      const schema_code = generate_schema_layout_code(strategy, schema_layout);

      const resolved_element_name = strategy.resolve_fully_qualified_type(element_type_str);
      const element_meta = strategy.registry.get_class_metadata(resolved_element_name, undefined, strategy.current_file_path);
      const is_enum = element_meta?.definition_type === 'enum';
      const is_abstract = element_meta?.is_abstract ?? false;
      const is_ref = element_info.is_ptr && !element_info.has_dynamic_data;

      if (is_ref) {
         imports.add('DynamicArrayOf');
         imports.add('IGuerreroArray');

         const target_type_str = element_info.element_type!;
         const ref_view_name = strategy.get_type_name_for_codegen(element_schema_info.class_name);

         const target_ts_type = PRIMITIVE_TYPE_DETAILS.get(strategy.resolve_fully_qualified_type(target_type_str))?.ts_type
            ?? strategy.get_type_name_for_codegen(target_type_str);

         if (!PRIMITIVE_TYPES.has(target_type_str)) {
            imports.add(target_type_str);
         }

         const code = `\
export class ${class_name} extends DynamicArrayOf<${ref_view_name}> implements IGuerreroArray<${target_ts_type}> {
   static readonly z_$schema: SchemaLayout = ${schema_code};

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
         ${ref_view_name},
         //
         ...args
      );
   }

   get(index: number): ${target_ts_type} | undefined {
      return this.z_$get_element_view(index)?.value;
   }

   set(index: number, value: ${target_ts_type}): boolean {
      if (index >= this.length) {
         this.length = index + 1;
      }

      const view = this.z_$get_element_view(index);

      if (view) {
         view.value = value;

         return true;
      }

      return false;
   }

   emplace(index?: number): ${target_ts_type} {
      const idx = index ?? this.length;

      if (idx >= this.length) {
         this.length = idx + 1;
      }

      return this.get(idx)!;
   }

   z_$read_public(index: number) {
      return this.get(index);
   }

   z_$write_public(index: number, value) {
      this.set(index, value);
   }

   z_$materialize_public(index: number) {
      return this.get(index)!;
   }
}

export interface ${class_name} extends IGuerreroArray<${target_ts_type}> {
   [index: number]: ${target_ts_type} | undefined;
}
`;
         return {
            code,
            imports,
            schema: schema_layout,
            internal_dependencies
         };
      }

      if (resolved_element_name === 'str') {
         imports.add('DynamicArrayString');
         imports.add('IGuerreroArray');

         const code = `\
export class ${class_name} extends DynamicArrayString implements IGuerreroArray<string> {
   static readonly z_$schema: SchemaLayout = ${schema_code};
}

export interface ${class_name} extends IGuerreroArray<string> {
   [index: number]: string | undefined;
}
`;
         return {
            code,
            imports,
            schema: schema_layout,
            internal_dependencies
         };
      }

      if (
         PRIMITIVE_TYPES.has(resolved_element_name)
         || is_enum
      ) {
         imports.add('DynamicArrayPrimitive');
         imports.add('DynamicArray');
         imports.add('IGuerreroArray');
         imports.add('PrimitiveView');

         let primitive_type_str = resolved_element_name;

         if (is_enum) {
            imports.add(element_type_str);

            const size = element_schema.total_size;

            switch (size) {
               case 1: {
                  primitive_type_str = 'u8';

                  break;
               }

               case 2: {
                  primitive_type_str = 'u16';

                  break;
               }

               case 4: {
                  primitive_type_str = 'u32';

                  break;
               }

               default: {
                  primitive_type_str = 'u8';

                  break;
               }
            }
         }

         const details = PRIMITIVE_TYPE_DETAILS.get(primitive_type_str)!;
         const primitive_view_info = strategy.get_or_generate_view_and_schema_for_type(primitive_type_str);
         const primitive_view_class_name = strategy.get_type_name_for_codegen(primitive_view_info.class_name);
         internal_dependencies.add(primitive_view_info.class_name);

         const ts_type = is_enum ? strategy.get_type_name_for_codegen(element_type_str) : details.ts_type;

         const code = `\
export class ${class_name} extends DynamicArrayPrimitive<${primitive_view_class_name}, ${ts_type}> implements IGuerreroArray<${ts_type}> {
   static readonly z_$schema: SchemaLayout = ${schema_code};

   constructor(
      buffer: ArrayBufferLike,
      byte_offset: Pointer,
      allocator: IAllocator,
      //
      owner_constructor: IViewConstructor<IView> | undefined,
      owner_allocation_ptr: Pointer | undefined,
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
         false,
         //
         ${primitive_view_class_name},
         //
         ...args
      );
   }
}

export interface ${class_name} extends IGuerreroArray<${ts_type}> {
   [index: number]: ${ts_type} | undefined;
}
`;
         return {
            code,
            imports,
            schema: schema_layout,
            internal_dependencies
         };
      }

      if (is_abstract) {
         imports.add('DynamicArrayAbstract');
         imports.add(element_type_str);

         const registry_name = strategy.get_abstract_registry_var_name(resolved_element_name);
         const registry_getter_name = `get_${registry_name}`;

         strategy.current_file_internal_imports?.add(registry_getter_name);

         const element_type_codegen_name = strategy.get_type_name_for_codegen(element_type_str);

         const code = `\
export class ${class_name} extends DynamicArrayAbstract<${element_type_codegen_name}> implements IGuerreroArray<${element_type_codegen_name}> {
   static readonly z_$schema: SchemaLayout = ${schema_code};

   constructor(
      buffer: ArrayBufferLike,
      byte_offset: Pointer,
      allocator: IAllocator,
      //
      owner_constructor: IViewConstructor<IView> | undefined,
      owner_allocation_ptr: Pointer | undefined,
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
         false,
         //
         ...args
      );
   }

   z_$get_registry() {
      return ${registry_getter_name}();
   }
}

export interface ${class_name} extends IGuerreroArray<${element_type_codegen_name}> {
   [index: number]: ${element_type_codegen_name} | undefined;
}
`;
         return {
            code,
            imports,
            schema: schema_layout,
            internal_dependencies
         };
      }

      imports.add('DynamicArrayOf');

      const result = strategy.get_or_generate_view_and_schema_for_type(element_type_str, strategy.current_file_path);
      const element_view_class_name = strategy.get_type_name_for_codegen(result.class_name);

      if (result.class_name.startsWith('___intr_View_')) {
         internal_dependencies.add(result.class_name);
      } else {
         imports.add(result.class_name);
      }

      if (element_type_node.kind === 'identifier') {
         imports.add(element_type_node.name);
      }

      const code = `\
export class ${class_name} extends DynamicArrayOf<${element_view_class_name}> implements IGuerreroArray<${element_view_class_name}> {
   static readonly z_$schema: SchemaLayout = ${schema_code};
   
   constructor(
      buffer: ArrayBufferLike,
      byte_offset: Pointer,
      allocator: IAllocator,
      //
      owner_constructor: IViewConstructor<IView> | undefined,
      owner_allocation_ptr: Pointer | undefined,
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
         false,
         //
         ${element_view_class_name},
         //
         ...args
      );
   }
}

export interface ${class_name} {
   [index: number]: ${element_view_class_name} | undefined;
}
`;
      return {
         code,
         imports,
         schema: schema_layout,
         internal_dependencies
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

      const is_optional = property_layout.is_optional ?? false;

      const effective_type = get_effective_property_type(property_layout);
      const view_type_info = strategy.get_or_generate_view_and_schema_for_type(effective_type);
      const view_type = strategy.get_type_name_for_codegen(view_type_info.class_name);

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

      const effective_type = get_effective_property_type(property_layout);
      const type_node = new TypeParser(effective_type).parse();

      let element_type_str: string;

      if (type_node.kind === 'array') {
         element_type_str = stringify_type_node(type_node.element_type);
      } else if (type_node.kind === 'generic') {
         element_type_str = stringify_type_node(type_node.type_arguments[0]!);
      } else {
         // fallback
         element_type_str = property_layout.binary_info.element_type!;
      }

      const is_optional = property_layout.binary_info.is_optional;

      const view_type_info = strategy.get_or_generate_view_and_schema_for_type(effective_type);
      const view_type = strategy.get_type_name_for_codegen(view_type_info.class_name);

      const resolved_element_name = strategy.resolve_fully_qualified_type(element_type_str);

      const element_meta = strategy.registry.get_class_metadata(resolved_element_name, undefined, strategy.current_file_path);
      const is_enum = element_meta?.definition_type === 'enum';

      let value_type: string;

      if (resolved_element_name === 'str') {
         value_type = 'string';
      } else if (PRIMITIVE_TYPES.has(resolved_element_name)) {
         value_type = PRIMITIVE_TYPE_DETAILS.get(resolved_element_name)!.ts_type;
      } else if (is_enum) {
         value_type = strategy.get_type_name_for_codegen(element_type_str);
      } else {
         const element_view_info = strategy.get_or_generate_view_and_schema_for_type(element_type_str);

         value_type = strategy.get_type_name_for_codegen(element_view_info.class_name);
      }

      const setter_param = is_optional
         ? `value?: ${view_type} | Iterable<${value_type}>`
         : `value: ${view_type} | Iterable<${value_type}>`;

      const mw_start = strategy.generate_middleware_from_type('generate_setter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_setter_after_safety_check', property_layout, class_name);
      const mw_ba = strategy.generate_middleware_from_type('generate_setter_before_assignment', property_layout, class_name);
      const mw_end = strategy.generate_middleware_from_type('generate_setter_end', property_layout, class_name);

      const optional_logic = is_optional
         ? `\n\n\
      if (value == null) {
         dest.free();
         
         ${mw_ba}
         ${mw_end}
         return;
      }\n\n\
`
         : '';

      return `\
   ${setter_access} ${prop_key_str}(${setter_param}) {
${mw_start}
      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;

      this.${private_prop_name}.z_$byte_offset = this.z_$byte_offset + prop_schema.offset;

      const dest = this.${private_prop_name};
${optional_logic}
${mw_asc}

${mw_ba}
      dest.z_$copy_from(value);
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
      property_layout: PropertyLayout
   ): string | undefined {
      const prop_key_str = String(property_layout.property_key);

      if (property_layout.use_deep_equality) {
         return `\
      hash = (Math.imul(31, hash) + (this.${prop_key_str}?.z_$hash?.() ?? 0)) | 0;
`;
      }

      return;
   }

   generate_equals_statement(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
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
      const view_type_info = strategy.get_or_generate_view_and_schema_for_type(variant.type_string);
      const view_class_name = strategy.get_type_name_for_codegen(view_type_info.class_name);

      return `\
      if (
         value instanceof ${view_class_name}
         || Array.isArray(value)
      ) {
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
}