'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/codegen/propgen/collections/array/fixed/index.ts
 */

import type { PropertyLayout, SchemaLayout, UnionVariantMetadata, BinaryTypeInfo, MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';
import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { TypeParser, stringify_type_node } from '@eldritch-engine/guerrero-core/layout/parser';
import { generate_schema_layout_code, sanitize_type_for_name } from '@eldritch-engine/guerrero-core/utils/schema';
import { get_effective_property_type } from '@eldritch-engine/guerrero-core/codegen/utils';

import { PRIMITIVE_TYPE_DETAILS, PRIMITIVE_TYPES } from '@self/metadata';

export class FixedArrayPropgen implements IPropertyCodegen {
   can_handle_type_node(
      strategy: ICodegenStrategy,
      //
      node: TypeNode
   ): boolean {
      if (
         node.kind === 'generic'
         && node.name === 'fixed_arr'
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
      let count: number;

      if (node.kind === 'generic') {
         if (node.type_arguments.length !== 2) {
            throw new Error(`fixed_arr expects exactly 2 arguments (type, count), got ${node.type_arguments.length}`);
         }

         element_type_node = node.type_arguments[0]!;
         const count_node = node.type_arguments[1]!;

         if (count_node.kind === 'identifier') {
            const parsed = Number.parseInt(count_node.name, 10);

            if (Number.isNaN(parsed)) {
               throw new Error(`fixed_arr count argument must be a number literal, got '${count_node.name}' (constants/variables are not supported)`);
            }

            count = parsed;
         } else {
            const str = stringify_type_node(count_node);
            const parsed = Number.parseInt(str, 10);

            if (Number.isNaN(parsed)) {
               throw new Error(`fixed_arr count argument invalid: ${str}`);
            }

            count = parsed;
         }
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
            has_dynamic_data: element_info.has_dynamic_data
               ?? false,
            properties: []
         };
      }

      return {
         size: element_info.size * count,
         alignment: element_info.alignment,
         element_type: element_type_str,
         element_count: count,
         is_nested_struct: element_info.is_nested_struct,
         has_dynamic_data: element_info.has_dynamic_data,
         element_schema: element_schema,
      };
   }

   can_handle(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): boolean {
      const pl_binary_info = property_layout.binary_info;

      const type_to_check = get_effective_property_type(property_layout);
      const type_to_check_parsed = new TypeParser(type_to_check).parse();

      if (this.can_handle_type_node(strategy, type_to_check_parsed)) {
         return true;
      }

      const element_type_str = pl_binary_info.element_type;

      if (!element_type_str) {
         return false;
      }

      const resolved_element_name = strategy.resolve_fully_qualified_type(element_type_str);
      const meta = strategy.registry.get_class_metadata(resolved_element_name, undefined, strategy.current_file_path);
      const is_enum = meta?.definition_type === 'enum';
      const is_abstract = meta?.is_abstract ?? false;

      return (
         pl_binary_info.element_count != null
         && pl_binary_info.element_count > 0
         && pl_binary_info.element_type != null
         && (
            PRIMITIVE_TYPES.has(pl_binary_info.element_type as string)
            || is_enum
            || is_abstract
            || pl_binary_info.is_nested_struct
            || pl_binary_info.element_type === 'str'
            || type_to_check_parsed.kind === 'identifier'
         )
         && !pl_binary_info.is_dynamic
      );
   }

   get_required_imports(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): Set<string> {
      const type_to_check = get_effective_property_type(property_layout);
      const type_node = new TypeParser(type_to_check).parse();

      let element_type_str: string;
      let count: number;

      if (
         type_node.kind === 'generic'
         && type_node.name === 'fixed_arr'
      ) {
         element_type_str = stringify_type_node(type_node.type_arguments[0]!);
         count = property_layout.binary_info.element_count!;
      } else {
         element_type_str = property_layout.binary_info.element_type!;
         count = property_layout.binary_info.element_count!;
      }

      const imports = new Set<string>();

      imports.add('POINTER_SIZE');
      imports.add('FixedArray');
      imports.add('IViewConstructor');
      imports.add('TlsfAllocator');
      imports.add('IGuerreroFixedArray');
      imports.add('IHashable');

      const element_info = strategy.resolver.resolve(element_type_str, false, undefined, strategy.current_file_path).binary_type_info;

      const is_ref = element_info.is_ptr
         && !element_info.has_dynamic_data;

      const resolved_element_name = strategy.resolve_fully_qualified_type(element_type_str);
      const meta = strategy.registry.get_class_metadata(resolved_element_name, undefined, strategy.current_file_path);
      const is_enum = meta?.definition_type === 'enum';
      const is_abstract = meta?.is_abstract ?? false;

      if (is_ref) {
         const target_type_str = element_info.element_type!;
         const view_info = strategy.get_or_generate_view_and_schema_for_type(element_type_str, strategy.current_file_path);

         imports.add(strategy.get_type_name_for_codegen(view_info.class_name));

         if (!PRIMITIVE_TYPES.has(target_type_str)) {
            imports.add(target_type_str);
         }
      } else if (element_type_str === 'str') {
         imports.add('FixedArrayString');
         imports.add('DynamicString');
         imports.add('hash_djb2');
      } else if (
         PRIMITIVE_TYPES.has(element_type_str)
         || is_enum
      ) {
         imports.add('FixedArrayPrimitive');
         imports.add('PrimitiveView');

         if (is_enum) {
            imports.add(element_type_str);
         }
      } else if (is_abstract) {
         imports.add('FixedArrayAbstract');
         imports.add(element_type_str);

         const registry_name = strategy.get_abstract_registry_var_name(resolved_element_name);
         const registry_getter_name = `get_${registry_name}`;

         imports.add(registry_getter_name);
         strategy.current_file_internal_imports?.add(registry_getter_name);
      } else {
         imports.add('FixedArrayOf');

         const view_info = strategy.get_or_generate_view_and_schema_for_type(element_type_str);
         imports.add(strategy.get_type_name_for_codegen(view_info.class_name));

         const el_node = new TypeParser(element_type_str).parse();

         if (el_node.kind === 'identifier') {
            imports.add(el_node.name);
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
   ${private_prop_name}?: ${view_type_name};
`;
   }

   generate_schema_property_extension(
      strategy: ICodegenStrategy,
      //
      layout: PropertyLayout,
      class_name: string
   ): string | undefined {
      const type_node = new TypeParser(get_effective_property_type(layout)).parse();

      if (
         type_node.kind !== 'generic'
         || type_node.name !== 'fixed_arr'
      ) {
         return;
      }

      const element_type_str = stringify_type_node(type_node.type_arguments[0]!);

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
      if (
         type_node.kind === 'generic'
         && type_node.name === 'fixed_arr'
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
      let element_type_node: TypeNode;
      let count: number;

      if (
         type_node.kind === 'generic'
         && type_node.name === 'fixed_arr'
      ) {
         element_type_node = type_node.type_arguments[0]!;
         const count_arg = type_node.type_arguments[1]!;

         if (count_arg.kind === 'identifier') {
            count = Number.parseInt(count_arg.name, 10);
         } else {
            count = 0;
         }
      } else {
         throw new Error('can only handle generic fixed_arr');
      }

      const element_type_str = stringify_type_node(element_type_node);

      const imports = new Set<string>([
         'SchemaLayout',
         'POINTER_SIZE',
         'IViewConstructor',
         'Pointer',
         'TlsfAllocator',
         'IGuerreroFixedArray',
         'IHashable'
      ]);

      const internal_dependencies = new Set<string>();

      const element_resolved = strategy.resolver.resolve(element_type_str, false, undefined, strategy.current_file_path);
      const element_info = element_resolved.binary_type_info;

      const array_schema_layout: SchemaLayout = {
         class_name: class_name,
         total_size: element_info.size * count,
         alignment: element_info.alignment,
         has_dynamic_data: element_info.has_dynamic_data ?? false,
         properties: []
      };

      const schema_code = generate_schema_layout_code(strategy, array_schema_layout);

      const resolved_element_name = strategy.resolve_fully_qualified_type(element_type_str);
      const element_meta = strategy.registry.get_class_metadata(resolved_element_name, undefined, strategy.current_file_path);
      const is_enum = element_meta?.definition_type === 'enum';
      const is_abstract = element_meta?.is_abstract ?? false;
      const is_ref = element_info.is_ptr && !element_info.has_dynamic_data;

      const hash_method = this.z_$generate_hash_method_for_standalone(element_type_str, is_enum);
      const equals_method = this.z_$generate_equals_method_for_standalone(element_type_str, is_enum);

      if (is_ref) {
         imports.add('FixedArrayOf');

         const target_type_str = element_info.element_type!;
         const element_view_info = strategy.get_or_generate_view_and_schema_for_type(element_type_str, strategy.current_file_path);
         const ref_view_name = strategy.get_type_name_for_codegen(element_view_info.class_name);

         internal_dependencies.add(element_view_info.class_name);

         const target_ts_type = PRIMITIVE_TYPE_DETAILS.get(strategy.resolve_fully_qualified_type(target_type_str))?.ts_type
            ?? strategy.get_type_name_for_codegen(target_type_str);

         if (!PRIMITIVE_TYPES.has(target_type_str)) {
            imports.add(target_type_str);
         }

         const accessors = this.z_$generate_indexed_accessors(count, target_ts_type);

         const code = `\
export class ${class_name} extends FixedArrayOf<${ref_view_name}, ${count}> implements IGuerreroFixedArray<${target_ts_type}, ${count}>, IHashable {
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
         ${ref_view_name},
         ${count},
         //
         ...args
      );
   }

   get(index: number): ${target_ts_type} | undefined {
      return this.z_$get_element_view(index)?.value;
   }

   set(index: number, value: ${target_ts_type}): boolean {
      const view = this.z_$get_element_view(index);

      if (view) {
         view.value = value;

         return true;
      }

      return false;
   }

   emplace(index?: number): ${target_ts_type} {
      /// #if IS_SAFETY_ENABLED
      if (index == null) {
         throw new Error('fixed arrays require index for emplace');
      }
      /// #endif

      return this.get(index)!;
   }

   z_$read_public(index: number) {
      return this.get(index);
   }

   z_$write_public(index: number, value) {
      this.set(index, value);
   }
   
${accessors}

${hash_method}

${equals_method}
}

export interface ${class_name} extends IGuerreroFixedArray<${target_ts_type}, ${count}> {
   [index: number]: ${target_ts_type} | undefined;
}
`;
         return {
            code,
            imports,
            schema: array_schema_layout,
            internal_dependencies
         };
      }

      if (element_type_str === 'str') {
         imports.add('FixedArrayString');
         imports.add('hash_djb2');

         const accessors = this.z_$generate_indexed_accessors(count, 'string');

         const code = `\
export class ${class_name} extends FixedArrayString<${count}> implements IHashable  {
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
         ${count},
         //
         ...args
      );
   }

${accessors}

${hash_method}

${equals_method}
}
`;
         return {
            code,
            imports,
            schema: array_schema_layout,
            internal_dependencies
         };
      } else if (
         PRIMITIVE_TYPES.has(element_type_str)
         || is_enum
      ) {
         imports.add('FixedArrayPrimitive');
         imports.add('FixedArray');
         //
         imports.add('PrimitiveView');

         let primitive_type_str = element_type_str;

         if (is_enum) {
            imports.add(element_type_str);

            const size = element_info.size;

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
               }
            }
         }

         const details = PRIMITIVE_TYPE_DETAILS.get(primitive_type_str)!;

         const ts_type = is_enum
            ? strategy.get_type_name_for_codegen(element_type_str)
            : details.ts_type;

         const primitive_view_info = strategy.get_or_generate_view_and_schema_for_type(primitive_type_str);
         const primitive_view_class_name = strategy.get_type_name_for_codegen(primitive_view_info.class_name);

         internal_dependencies.add(primitive_view_info.class_name);

         const accessors = this.z_$generate_indexed_accessors(count, ts_type);

         const code = `\
export class ${class_name} extends FixedArrayPrimitive<${primitive_view_class_name}, ${ts_type}, ${count}> implements IHashable {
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
         ${count},
         //
         ...args
      );
   }

${accessors}

${hash_method}

${equals_method}
}
`;
         return {
            code,
            imports,
            schema: array_schema_layout,
            internal_dependencies
         };
      } else if (is_abstract) {
         imports.add('FixedArrayAbstract');
         imports.add(element_type_str);

         const registry_name = strategy.get_abstract_registry_var_name(resolved_element_name);
         const registry_getter_name = `get_${registry_name}`;

         strategy.current_file_internal_imports?.add(registry_getter_name);

         const element_type_codegen_name = strategy.get_type_name_for_codegen(element_type_str);
         const accessors = this.z_$generate_indexed_accessors(count, element_type_codegen_name);

         const code = `\
export class ${class_name} extends FixedArrayAbstract<${element_type_codegen_name}, ${count}> implements IHashable {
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
         ${count},
         //
         ...args
      );
   }

   z_$get_registry() {
      return ${registry_getter_name}();
   }

${accessors}

${hash_method}

${equals_method}
}
`;
         return {
            code,
            imports,
            schema: array_schema_layout,
            internal_dependencies
         };
      } else {
         imports.add('FixedArrayOf');

         const result = strategy.get_or_generate_view_and_schema_for_type(element_type_str);
         const element_view_class_name = strategy.get_type_name_for_codegen(result.class_name);

         if (result.class_name.startsWith('___intr_View_')) {
            internal_dependencies.add(result.class_name);
         } else {
            imports.add(result.class_name);
         }

         if (element_type_node.kind === 'identifier') {
            imports.add(element_type_node.name);
         }

         const accessors = this.z_$generate_indexed_accessors(count, element_view_class_name);

         const code = `\
export class ${class_name} extends FixedArrayOf<${element_view_class_name}, ${count}> implements IHashable {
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
         ${count},
         //
         ...args
      );
   }
   
${accessors}

${hash_method}

${equals_method}
}
`;
         return {
            code,
            imports,
            schema: array_schema_layout,
            internal_dependencies
         };
      }
   }

   generate_getter(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const prop_key_str = String(property_layout.property_key);
      const private_prop_name = `z_$${prop_key_str}_view`;

      const effective_type = get_effective_property_type(property_layout);
      const view_type_info = strategy.get_or_generate_view_and_schema_for_type(effective_type);
      const view_type = strategy.get_type_name_for_codegen(view_type_info.class_name);

      const constructor_call = `\
new ${view_type}(
            this.z_$buffer,
            this.z_$byte_offset + prop_schema.offset,
            this.z_$allocator,
            ${class_name},
            this.z_$byte_offset
         )\
`;

      const return_type_name = view_type;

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
   get ${prop_key_str}(): ${return_type_name} {
${mw_start}
      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;

      if (this.${private_prop_name} == null) {
         this.${private_prop_name} = ${constructor_call};
      } else {
         this.${private_prop_name}.z_$byte_offset = this.z_$byte_offset + prop_schema.offset;
      }
${mw_asc}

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
      const setter_access = property_layout.read_only ? 'private set' : 'set';
      const prop_key_str = String(property_layout.property_key);

      const effective_type = get_effective_property_type(property_layout);
      const type_node = new TypeParser(effective_type).parse();

      let element_type_str: string;
      let count: number;

      if (
         type_node.kind === 'generic'
         && type_node.name === 'fixed_arr'
      ) {
         element_type_str = stringify_type_node(type_node.type_arguments[0]!);
         count = property_layout.binary_info.element_count!;
      } else {
         element_type_str = property_layout.binary_info.element_type!;
         count = property_layout.binary_info.element_count!;
      }

      const view_type_info = strategy.get_or_generate_view_and_schema_for_type(effective_type);
      const view_class_name_for_type_hint = strategy.get_type_name_for_codegen(view_type_info.class_name);

      const resolved_element_name = strategy.resolve_fully_qualified_type(element_type_str);
      const meta = strategy.registry.get_class_metadata(resolved_element_name, undefined, strategy.current_file_path);
      const is_enum = meta?.definition_type === 'enum';

      let value_ts_type: string;

      if (PRIMITIVE_TYPES.has(element_type_str)) {
         value_ts_type = PRIMITIVE_TYPE_DETAILS.get(element_type_str)!.ts_type;
      } else if (element_type_str === 'str') {
         value_ts_type = 'string';
      } else if (is_enum) {
         value_ts_type = strategy.get_type_name_for_codegen(element_type_str);
      } else {
         const element_view_info = strategy.get_or_generate_view_and_schema_for_type(element_type_str);

         value_ts_type = strategy.get_type_name_for_codegen(element_view_info.class_name);
      }

      const tuple_type = `[${new Array(count).fill(value_ts_type).join(', ')}]`;
      const setter_param = `value: ${tuple_type} | ${view_class_name_for_type_hint} | Iterable<${value_ts_type}>`;

      const mw_start = strategy.generate_middleware_from_type('generate_setter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_setter_after_safety_check', property_layout, class_name);
      const mw_ba = strategy.generate_middleware_from_type('generate_setter_before_assignment', property_layout, class_name);
      const mw_end = strategy.generate_middleware_from_type('generate_setter_end', property_layout, class_name);

      return `\
   ${setter_access} ${prop_key_str}(${setter_param}) {
${mw_start}
${mw_asc}
${mw_ba}
      this.${prop_key_str}.z_$copy_from(value);
${mw_end}
   }`;
   }

   generate_free_statement(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): string | undefined {
      const element_type = property_layout.binary_info.element_type!;

      const needs_element_free = (
         element_type === 'str'
         || property_layout.binary_info.is_nested_struct
         || property_layout.binary_info.has_dynamic_data
      );

      if (!needs_element_free) {
         return;
      }

      const prop_key_str = String(property_layout.property_key);

      return `\
      this.${prop_key_str}.free?.();\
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

      const view_type_info = strategy.get_or_generate_view_and_schema_for_type(variant.type_string);
      const view_type_name = strategy.get_type_name_for_codegen(view_type_info.class_name);

      const constructor_call = `\
new ${view_type_name}(
                     this.z_$buffer,
                     data_offset,
                     this.z_$allocator!,
                     ${class_name},
                     this.z_$byte_offset
                  )\
`;

      return `\
            case ${variant.tag}: {
               if (this.${private_prop_name} == null) {
                  this.${private_prop_name} = ${constructor_call};
               } else {
                  this.${private_prop_name}.z_$byte_offset = data_offset;
               }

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
      if (value instanceof ${view_class_name}) {
         new_tag = ${variant.tag};

         if (current_tag !== new_tag) {
            free_and_clear_current();

            this.z_$views.u8[tag_offset] = new_tag;
         }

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

      return `\
            case ${variant.tag}: {
               this.${prop_key_str}?.free?.();
               
               break;
            }\
`;
   }

   z_$generate_hash_method_for_standalone(
      element_type_str: string,
      is_enum: boolean = false
   ): string {
      let element_hash_logic: string;

      if (element_type_str === 'str') {
         element_hash_logic = 'hash_djb2(this.get(i) ?? "")';
      } else if (
         PRIMITIVE_TYPES.has(element_type_str)
         || is_enum
      ) {
         element_hash_logic = 'Number(this.get(i) ?? 0)';
      } else {
         element_hash_logic = 'this.get(i)?.z_$hash()';
      }

      return `\
   z_$hash(): number {
      let hash = 17;

      for (let i = 0; i < this.length; i++) {
         hash = (Math.imul(31, hash) + (${element_hash_logic})) | 0;
      }

      return hash;
   }\
`;
   }

   z_$generate_equals_method_for_standalone(
      element_type_str: string,
      is_enum: boolean = false
   ): string {
      let element_equals_logic: string;

      if (
         PRIMITIVE_TYPES.has(element_type_str)
         || element_type_str === 'str'
         || is_enum
      ) {
         element_equals_logic = `this[i] !== other[i]`;
      } else {
         element_equals_logic = `!this[i]?.z_$equals?.(other[i]!)`;
      }

      return `\
   z_$equals(other: this): boolean {
      if (this.length !== other.length) {
         return false;
      }

      for (let i = 0; i < this.length; i++) {
         if (${element_equals_logic}) {
            return false;
         }
      }

      return true;
   }\
`;
   }

   z_$generate_indexed_accessors(
      count: number,
      ts_type: string
   ): string {
      let accessors = '';

      for (let i = 0; i < count; i++) {
         accessors += `
   get [${i}](): ${ts_type} | undefined {
      return this.get(${i});
   }

   set [${i}](value: ${ts_type}) {
      this.set(${i}, value);
   }
`;
      }

      return accessors;
   }
}