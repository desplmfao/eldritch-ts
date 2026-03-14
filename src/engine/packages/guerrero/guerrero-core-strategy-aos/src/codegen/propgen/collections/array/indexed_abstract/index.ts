'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/codegen/propgen/collections/array/indexed_abstract/index.ts
 */

import type { PropertyLayout, SchemaLayout, BinaryTypeInfo, MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';
import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { TypeParser, stringify_type_node } from '@eldritch-engine/guerrero-core/layout/parser';
import { generate_schema_layout_code } from '@eldritch-engine/guerrero-core/utils/schema';
import { POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';
import { get_effective_property_type } from '@eldritch-engine/guerrero-core/codegen/utils';

export class AbstractIndexedArrayPropgen implements IPropertyCodegen {
   can_handle_type_node(
      strategy: ICodegenStrategy,
      //
      node: TypeNode
   ): boolean {
      if (
         node.kind !== 'generic'
         || node.name !== 'abstract_indexed_arr'
      ) {
         return false;
      }

      return true;
   }

   calculate_binary_info(
      strategy: ICodegenStrategy,
      resolver: ITypeResolver,
      //
      node: TypeNode,
      prop_metadata?: MetadataProperty,
      context_file_path?: string
   ): BinaryTypeInfo {
      const inner_node = node.kind === 'generic'
         ? node.type_arguments[0]!
         : node;

      const inner_type_str = stringify_type_node(inner_node);

      const inner_resolved = resolver.resolve(inner_type_str, false, undefined, context_file_path);

      return {
         size: POINTER_SIZE,
         alignment: POINTER_SIZE,
         is_dynamic: true,
         has_dynamic_data: true,
         is_ptr: true,
         is_indexed_abstract: true,
         element_type: inner_type_str,
         element_schema: inner_resolved.schema_layout
      };
   }

   can_handle(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): boolean {
      return !!property_layout.binary_info.is_indexed_abstract;
   }

   get_required_imports(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): Set<string> {
      const type_to_check = get_effective_property_type(property_layout);
      const type_node = new TypeParser(type_to_check).parse();

      const inner_node = type_node.kind === 'generic'
         ? type_node.type_arguments[0]!
         : type_node;

      const array_node = inner_node.kind === 'array'
         ? inner_node.element_type
         : inner_node;

      const abstract_base_name = stringify_type_node(array_node);

      const registry_name = strategy.get_abstract_registry_var_name(abstract_base_name);
      const registry_getter_name = `get_${registry_name}`;

      return new Set([
         'POINTER_SIZE',
         'IViewConstructor',
         'TlsfAllocator',
         //
         'DynamicArrayIndexedAbstract',
         //
         registry_getter_name
      ]);
   }

   generate_private_view_field(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): string {
      const prop_key_str = String(property_layout.property_key);
      const view_info = strategy.get_or_generate_view_and_schema_for_type(get_effective_property_type(property_layout));
      const view_type_name = strategy.get_type_name_for_codegen(view_info.class_name);

      return `\
   z_$${prop_key_str}_view!: ${view_type_name};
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

      const view_info = strategy.get_or_generate_view_and_schema_for_type(get_effective_property_type(property_layout));
      const view_type_name = strategy.get_type_name_for_codegen(view_info.class_name);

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

      const inner_node = type_node.kind === 'generic'
         ? type_node.type_arguments[0]!
         : type_node;

      const array_node = inner_node.kind === 'array'
         ? inner_node.element_type
         : inner_node;

      const abstract_base_name = stringify_type_node(array_node);

      const registry_name = strategy.get_abstract_registry_var_name(abstract_base_name);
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
      return type_node.kind === 'generic'
         && type_node.name === 'abstract_indexed_arr';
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
      const inner_node = (type_node as any).type_arguments[0]!;

      const array_node = inner_node.kind === 'array'
         ? inner_node.element_type
         : inner_node;

      const abstract_base_name = stringify_type_node(array_node);

      const imports = new Set<string>([
         'SchemaLayout',
         'POINTER_SIZE',
         'IViewConstructor',
         'Pointer',
         'TlsfAllocator',
         //
         'DynamicArrayIndexedAbstract'
      ]);

      const registry_name = strategy.get_abstract_registry_var_name(abstract_base_name);
      const registry_getter_name = `get_${registry_name}`;

      strategy.current_file_internal_imports?.add(registry_getter_name);

      const schema_layout: SchemaLayout = {
         class_name: class_name,
         total_size: POINTER_SIZE,
         alignment: POINTER_SIZE,
         has_dynamic_data: true,
         properties: []
      };

      const code = `\
export class ${class_name} extends DynamicArrayIndexedAbstract<${abstract_base_name}> {
   static readonly z_$schema: SchemaLayout = ${generate_schema_layout_code(strategy, schema_layout)};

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
      const prop_key_str = String(property_layout.property_key);
      const private_prop_name = `z_$${prop_key_str}_view`;

      const effective_type = get_effective_property_type(property_layout);
      const view_type_info = strategy.get_or_generate_view_and_schema_for_type(effective_type);
      const view_type = strategy.get_type_name_for_codegen(view_type_info.class_name);

      return `\
   get ${prop_key_str}(): ${view_type} {
      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;
      this.${private_prop_name}.z_$byte_offset = this.z_$byte_offset + prop_schema.offset;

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
      const prop_key_str = String(property_layout.property_key);

      return `\
   set ${prop_key_str}(value) {
      this.${prop_key_str}.z_$copy_from(value);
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
}