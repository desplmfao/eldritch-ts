'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/codegen/propgen/composites/tuple/index.ts
 */

import type { PropertyLayout, SchemaLayout, BinaryTypeInfo, MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode, TupleTypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { stringify_type_node } from '@eldritch-engine/guerrero-core/layout/parser';
import { generate_schema_layout_code } from '@eldritch-engine/guerrero-core/utils/schema';
import { align_offset } from '@eldritch-engine/guerrero-core/layout/calculator';
import { get_effective_property_type } from '@eldritch-engine/guerrero-core/codegen/utils';

import { PRIMITIVE_TYPE_DETAILS } from '@self/metadata';

export class TuplePropgen implements IPropertyCodegen {
   can_handle_type_node(
      strategy: ICodegenStrategy,
      //
      node: TypeNode
   ): boolean {
      return node.kind === 'tuple';
   }

   calculate_binary_info(
      strategy: ICodegenStrategy,
      resolver: ITypeResolver,
      //
      node: TypeNode,
      prop_metadata?: MetadataProperty,
      context_file_path?: string
   ): BinaryTypeInfo {
      if (node.kind !== 'tuple') {
         throw new Error('expects tuple node');
      }

      const element_schemas: SchemaLayout[] = [];

      let has_dynamic_data = false;
      let max_alignment = 1;
      let total_size = 0;

      for (const element of node.element_types) {
         const type_str = stringify_type_node(element);
         const resolved = resolver.resolve(type_str, false, undefined, context_file_path);

         if (resolved.binary_type_info.has_dynamic_data) {
            has_dynamic_data = true;
         }

         if (resolved.schema_layout) {
            element_schemas.push(resolved.schema_layout);
         }

         const align = resolved.binary_type_info.alignment;
         max_alignment = Math.max(max_alignment, align);
         total_size = align_offset(total_size, align);
         total_size += resolved.binary_type_info.size;
      }

      total_size = align_offset(total_size, max_alignment);

      return {
         size: total_size,
         alignment: max_alignment,
         is_tuple: true,
         is_ptr: false, // tuples are inline
         is_dynamic: has_dynamic_data,
         has_dynamic_data: has_dynamic_data,
         element_schemas: element_schemas
      };
   }

   can_handle(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): boolean {
      return property_layout.binary_info.is_tuple
         ?? false;
   }

   can_handle_as_standalone(
      type_node: TypeNode
   ): boolean {
      return type_node.kind === 'tuple';
   }

   get_required_imports(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): Set<string> {
      const imports = new Set<string>();

      if (!property_layout.binary_info.element_schemas) {
         return imports;
      }

      for (const element_schema of property_layout.binary_info.element_schemas) {
         const element_type_str = element_schema.class_name!;

         const resolved = strategy.resolver.resolve(element_type_str);

         const mock_layout = {
            type: element_type_str,
            binary_info: resolved.binary_type_info
         } as PropertyLayout;

         const propgen = strategy.propgens.find((p) => {
            return p.can_handle(strategy, mock_layout);
         });

         if (propgen) {
            for (const imp of propgen.get_required_imports(strategy, mock_layout)) {
               imports.add(imp);
            }
         } else if (resolved.binary_type_info.is_nested_struct) {
            imports.add(element_type_str);
         }
      }

      return imports;
   }

   generate_private_view_field(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): string | undefined {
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

      const effective_type = get_effective_property_type(property_layout);
      const view_type_info = strategy.get_or_generate_view_and_schema_for_type(effective_type);
      const view_type = strategy.get_type_name_for_codegen(view_type_info.class_name);

      const is_optional = property_layout.binary_info.is_optional;
      const return_type = is_optional ? `${view_type} | undefined` : view_type;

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
   get ${prop_key_str}(): ${return_type} {
${mw_start}
      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;
      const presence_flag = this.z_$view.getUint8(this.z_$byte_offset + prop_schema.offset);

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
      const setter_access = property_layout.read_only
         ? 'private set'
         : 'set';

      const prop_key_str = String(property_layout.property_key);
      const is_optional = property_layout.binary_info.is_optional;

      const effective_type = get_effective_property_type(property_layout);
      const view_type_info = strategy.get_or_generate_view_and_schema_for_type(effective_type);
      const view_type_name = strategy.get_type_name_for_codegen(view_type_info.class_name);

      const setter_type = `Iterable<any> | ${view_type_name}` + (is_optional ? ' | null' : '');

      const mw_start = strategy.generate_middleware_from_type('generate_setter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_setter_after_safety_check', property_layout, class_name);
      const mw_ba = strategy.generate_middleware_from_type('generate_setter_before_assignment', property_layout, class_name);
      const mw_end = strategy.generate_middleware_from_type('generate_setter_end', property_layout, class_name);

      const optional_logic = is_optional ? `\
      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;

      if (value == null) {
         this.${prop_key_str}?.free?.();

         this.z_$view.setUint8(this.z_$byte_offset + prop_schema.offset, 0);
${mw_asc}
${mw_end}
         return;
      }

      this.z_$view.setUint8(this.z_$byte_offset + prop_schema.offset, 1);\
` : '';

      return `\
   ${setter_access} ${prop_key_str}(value: ${setter_type}) {
${mw_start}
${optional_logic}
${mw_asc}

${mw_ba}
      this.${prop_key_str}!.z_$copy_from(value);
${mw_end}
   }`;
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
      if (type_node.kind !== 'tuple') {
         throw new Error('can only handle tuples');
      }

      const { element_layouts, total_size, max_alignment, has_dynamic_data } = this.z_$calculate_tuple_layout(strategy, type_node);

      const imports = new Set<string>([
         'Struct',
         'SchemaLayout',
         'Pointer',
         'TlsfAllocator',
         'IViewConstructor',
         'IHashable',
      ]);

      const internal_dependencies = new Set<string>();

      let private_fields = '';
      let constructor_initializers = '';
      let accessors = '';
      let copy_statements = '';
      let free_statements = '';
      let hash_statements = '';
      let equals_statements = '';

      for (let i = 0; i < element_layouts.length; i++) {
         const layout = element_layouts[i]!;

         const propgen = strategy.propgens.find(
            (p) => {
               const mock_layout = {
                  type: layout.type,
                  binary_info: layout.binary_info
               } as PropertyLayout;

               return p.can_handle(strategy, mock_layout);
            }
         );

         if (!propgen) {
            throw new Error(`no propgen found for tuple element type ${layout.type}`);
         }

         const mock_prop_layout: PropertyLayout = {
            property_key: `_${i}`,
            type: layout.type,
            order: i,
            offset: layout.offset,
            size: layout.size,
            alignment: layout.alignment,
            start_line: 0,
            start_column: 0,
            start_offset: 0,
            end_line: 0,
            end_column: 0,
            end_offset: 0,
            binary_info: layout.binary_info
         };

         for (const imp of propgen.get_required_imports(strategy, mock_prop_layout)) {
            imports.add(imp);
         }

         const priv_field = propgen.generate_private_view_field?.(strategy, mock_prop_layout) ?? '';

         if (priv_field) {
            private_fields += priv_field.replace(/\?:/g, '!:') + '\n';
         }

         const ext = propgen.generate_constructor_extensions?.(strategy, mock_prop_layout, class_name);

         if (ext?.this_assignments) {
            constructor_initializers += ext.this_assignments + '\n';
         }

         accessors += propgen.generate_getter(strategy, mock_prop_layout, class_name) + '\n\n';
         accessors += propgen.generate_setter(strategy, mock_prop_layout, class_name) + '\n\n';

         const element_view_info = strategy.get_or_generate_view_and_schema_for_type(layout.type);
         const element_view_name = strategy.get_type_name_for_codegen(element_view_info.class_name);

         if (element_view_info.class_name.startsWith('___intr_View_')) {
            internal_dependencies.add(element_view_info.class_name);
         }

         const details = PRIMITIVE_TYPE_DETAILS.get(layout.type);
         const ts_type = details ? details.ts_type : element_view_name;

         accessors += `
   get [${i}]() {
      return this._${i};
   }

   set [${i}](value: ${ts_type}) {
      this._${i} = value;
   }
`;
         copy_statements += `\
      this[${i}] = source[${i}];
`;
         const free = propgen.generate_free_statement?.(strategy, mock_prop_layout, class_name);
         const hash = propgen.generate_hash_statement?.(strategy, mock_prop_layout, class_name);
         const equals = propgen.generate_equals_statement?.(strategy, mock_prop_layout, class_name);

         free_statements += free ? free + '\n' : '';
         hash_statements += hash ? hash + '\n' : '';
         equals_statements += equals ? equals + '\n\n' : '';
      }

      const get_method = `
   get(index: number): unknown {
      switch(index) {
${element_layouts
            .map((_, i) => `\
      case ${i}: {
         return this._${i};
      }`)
            .join(`
         `)}

         default: {
            return;
         }
      }
   }
`;

      const set_method = `
   set(index: number, value: unknown): boolean {
      switch(index) {
${element_layouts
            .map((_, i) => `\
         case ${i}: {
            this._${i} = value;
            
            return true;
         }`).join(`
         `)}

         default: {
            return false;
         }
      }
   }
`;

      const schema_layout: SchemaLayout = {
         class_name,
         total_size,
         alignment: max_alignment,
         properties: element_layouts.map((el, i) => ({ ...el, property_key: String(i), order: i })),
         has_dynamic_data
      };

      const schema_code = generate_schema_layout_code(strategy, schema_layout);

      const free_method = has_dynamic_data ? `\
   override free() {
${free_statements}
   }` : '';

      const hash_method = `\
   z_$hash(): number {
      let hash = 17;

${hash_statements}

      return hash;
   }
`;

      const equals_method = `\
   z_$equals(other: this): boolean {
      if (this === other) {
         return true;
      }

${equals_statements}

      return true;
   }
`;

      const code = `
export class ${class_name} extends Struct implements IHashable, Iterable<any> {
   static readonly z_$schema: SchemaLayout = ${schema_code};

${private_fields}

   constructor(
      buffer: ArrayBufferLike,
      byte_offset: Pointer,
      allocator?: IAllocator,
      //
      owner_constructor?: IViewConstructor<IView>,
      owner_allocation_ptr?: Pointer
   ) {
      super(
         buffer,
         byte_offset,
         allocator,
         //
         owner_constructor,
         owner_allocation_ptr,
         //
         false
      );
${constructor_initializers}
   }

   get length(): number {
      return ${element_layouts.length};
   }
   
${get_method}

${set_method}

${accessors}

   *[Symbol.iterator]() {
      for (let i = 0; i < this.length; i++) {
         yield this[i];
      }
   }

   *entries(): IterableIterator<[number, any]> {
      for (let i = 0; i < this.length; i++) {
         yield [i, this[i]];
      }
   }

   *keys(): IterableIterator<number> {
      for (let i = 0; i < this.length; i++) {
         yield i;
      }
   }

   values(): IterableIterator<any> {
      return this[Symbol.iterator]();
   }

   override z_$copy_from(source: any) {
${copy_statements}
   }

${free_method}

${hash_method}

${equals_method}
}`;

      return {
         code,
         imports,
         schema: schema_layout,
         internal_dependencies
      };
   }

   z_$calculate_tuple_layout(
      strategy: ICodegenStrategy,
      tuple_node: TupleTypeNode
   ) {
      let current_offset = 0;
      let max_alignment = 1;
      let has_dynamic_data = false;

      const element_layouts: (Omit<PropertyLayout, 'property_key' | 'order'>)[] = [];

      for (const element_type_node of tuple_node.element_types) {
         const type_string = stringify_type_node(element_type_node);
         const resolved = strategy.resolver.resolve(type_string);
         const element_info = resolved.binary_type_info;

         max_alignment = Math.max(max_alignment, element_info.alignment);

         if (element_info.has_dynamic_data) {
            has_dynamic_data = true;
         }

         current_offset = align_offset(current_offset, element_info.alignment);

         element_layouts.push({
            type: type_string,
            offset: current_offset,
            size: element_info.size,
            alignment: element_info.alignment,
            start_line: 0,
            start_column: 0,
            start_offset: 0,
            end_line: 0,
            end_column: 0,
            end_offset: 0,
            binary_info: element_info
         });

         current_offset += element_info.size;
      }

      const total_size = align_offset(current_offset, max_alignment);

      return {
         element_layouts,
         total_size,
         max_alignment,
         has_dynamic_data
      };
   }
}