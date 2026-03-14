'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/codegen/propgen/collections/set/index.ts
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

export class DynamicSetPropgen implements IPropertyCodegen {
   can_handle_type_node(
      strategy: ICodegenStrategy,
      //
      node: TypeNode
   ): boolean {
      return node.kind === 'generic'
         && node.name === 'set';
   }

   calculate_binary_info(
      strategy: ICodegenStrategy,
      resolver: ITypeResolver,
      //
      node: TypeNode,
      prop_metadata?: MetadataProperty,
      context_file_path?: string
   ): BinaryTypeInfo {
      if (node.kind === 'generic') {
         if (node.type_arguments.length !== 1) {
            throw new Error('set requires 1 argument (value)');
         }
      } else {
         throw new Error(`invalid node kind ${node.kind}`);
      }

      const element_type_node = node.type_arguments[0]!;
      const element_type_str = stringify_type_node(element_type_node);

      let element_schema: SchemaLayout | undefined;

      if (
         element_type_str !== 'str'
         && !PRIMITIVE_TYPES.has(element_type_str)
      ) {
         element_schema = strategy.get_or_generate_view_and_schema_for_type(element_type_str, context_file_path).schema;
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
      const type_to_check_parsed = new TypeParser(type_to_check).parse();

      let element_type_node: TypeNode;

      if (type_to_check_parsed.kind === 'generic') {
         element_type_node = type_to_check_parsed.type_arguments[0]!;
      } else {
         // fallback
         element_type_node = new TypeParser(property_layout.binary_info.element_type!).parse();
      }

      const element_type_str = stringify_type_node(element_type_node);
      const element_type_resolved = strategy.resolve_fully_qualified_type(element_type_str);

      const imports = new Set<string>();

      imports.add('POINTER_SIZE');
      imports.add('TlsfAllocator');
      imports.add('IViewConstructor');
      imports.add('DynamicSet');
      imports.add('NULLPTR');

      const element_info = strategy.resolver.resolve(element_type_str, false, undefined, strategy.current_file_path).binary_type_info;

      const is_ref = element_info.is_ptr
         && !element_info.has_dynamic_data;

      if (is_ref) {
         const target_type_str = element_info.element_type!;
         const view_info = strategy.get_or_generate_view_and_schema_for_type(element_type_str, strategy.current_file_path);

         imports.add(strategy.get_type_name_for_codegen(view_info.class_name));

         if (!PRIMITIVE_TYPES.has(target_type_str)) {
            imports.add(target_type_str);
         }
      } else if (element_type_resolved === 'str') {
         imports.add('DynamicSetString');
      } else if (PRIMITIVE_TYPES.has(element_type_resolved)) {
         imports.add('DynamicSetPrimitive');
         imports.add('PrimitiveView');
         imports.add('IMemoryViews');
      } else {
         imports.add('DynamicSetOf');

         const view_info = strategy.get_or_generate_view_and_schema_for_type(element_type_resolved);
         imports.add(strategy.get_type_name_for_codegen(view_info.class_name));

         if (element_type_node.kind === 'identifier') {
            imports.add(element_type_node.name);
         } else {
            imports.add(element_type_resolved);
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

   can_handle_as_standalone(
      type_node: TypeNode
   ): boolean {
      return type_node.kind === 'generic'
         && type_node.name === 'set';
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
      const set_node = type_node as GenericTypeNode;
      const element_type_node = set_node.type_arguments[0]!;
      const raw_element_type_str = stringify_type_node(element_type_node);
      const element_type_str = strategy.resolve_fully_qualified_type(raw_element_type_str);

      const internal_dependencies = new Set<string>();
      const imports = new Set<string>([
         'SchemaLayout',
         'POINTER_SIZE',
         'IViewConstructor',
         'Pointer',
         'TlsfAllocator'
      ]);

      const element_schema_info = strategy.get_or_generate_view_and_schema_for_type(raw_element_type_str);
      const element_schema = element_schema_info.schema;

      if (element_schema.class_name?.startsWith('___intr_View_')) {
         internal_dependencies.add(element_schema.class_name);
      }

      const element_info = strategy.resolver.resolve(raw_element_type_str, false, undefined, strategy.current_file_path).binary_type_info;

      const is_ref = element_info.is_ptr
         && !element_info.has_dynamic_data;

      const schema_layout: SchemaLayout = {
         class_name: class_name,
         total_size: POINTER_SIZE,
         alignment: POINTER_SIZE,
         has_dynamic_data: true,
         properties: [
            {
               property_key: 'elements',
               order: 0,
               type: raw_element_type_str,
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
                  element_type: raw_element_type_str,
                  element_schema: element_schema,
                  is_dynamic: true,
                  has_dynamic_data: true
               }
            }
         ]
      };

      const schema_code = generate_schema_layout_code(strategy, schema_layout);

      if (is_ref) {
         imports.add('DynamicSetOf');
         const target_type_str = element_info.element_type!;
         const ref_view_name = strategy.get_type_name_for_codegen(element_schema_info.class_name);

         const target_ts_type = PRIMITIVE_TYPE_DETAILS.get(strategy.resolve_fully_qualified_type(target_type_str))?.ts_type
            ?? strategy.get_type_name_for_codegen(target_type_str);

         if (!PRIMITIVE_TYPES.has(target_type_str)) {
            imports.add(target_type_str);
         }

         const code = `\
export class ${class_name} extends DynamicSetOf<${ref_view_name}> {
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
         //
         ...args
      );
   }

   add(value: ${target_ts_type}): this {
      const view = this.z_$s_view;

      view.z_$byte_offset = 0;
      view.value = value;

      super.add(view);

      return this;
   }

   has(value: ${target_ts_type}): boolean {
      const view = this.z_$s_view;

      view.z_$byte_offset = 0;
      view.value = value;

      return super.has(view);
   }

   delete(value: ${target_ts_type}): boolean {
      const view = this.z_$s_view;

      view.z_$byte_offset = 0;
      view.value = value;

      return super.delete(view);
   }

   z_$write_key_to_slot(
      view: DataView,
      offset: Pointer,
      value: K | K_Internal
   ): void
      const scratch = this.z_$s_view;

      scratch.z_$byte_offset = offset;
      scratch.value = value;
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

      if (element_type_str === 'str') {
         imports.add('DynamicSetString');

         const code = `\
export class ${class_name} extends DynamicSetString {
   static readonly z_$schema: SchemaLayout = ${schema_code};
}\
`;

         return {
            code,
            imports,
            schema: schema_layout,
            internal_dependencies
         };
      }

      if (PRIMITIVE_TYPES.has(element_type_str)) {
         imports.add('DynamicSetPrimitive');
         imports.add('PrimitiveView');
         imports.add('IMemoryViews');

         const details = PRIMITIVE_TYPE_DETAILS.get(element_type_str)!;
         const ts_type = details.ts_type;
         const view_helper_info = strategy.get_or_generate_view_and_schema_for_type(element_type_str);
         const view_helper_name = strategy.get_type_name_for_codegen(view_helper_info.class_name);

         internal_dependencies.add(view_helper_info.class_name);

         const code = `\
export class ${class_name} extends DynamicSetPrimitive<${ts_type}, ${view_helper_name}> {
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
         ${view_helper_name},
         //
         ...args
      );
   }

   get z_$key_size(): number {
      return ${details.size};
   }

   get z_$key_alignment(): number {
      return ${details.alignment};
   }

   z_$read_key(b: IMemoryViews, o: Pointer): ${ts_type} {
      return new ${view_helper_name}(
         b.data.buffer,
         o,
         undefined,
         //
         undefined,
         undefined,
         //
         false
      ).value;
   }

   z_$write_key(b: IMemoryViews, o: Pointer, v: ${ts_type}) {
      new ${view_helper_name}(
         b.data.buffer,
         o,
         undefined,
         //
         undefined,
         undefined,
         //
         false
      ).value = v;
   }

   z_$hash_key(key: ${ts_type}): number {
      return typeof key === 'bigint'
         ? Number(key & 0xFFFFFFFFn) | 0
         : Number(key) | 0;
   }
}`;
         return {
            code,
            imports,
            schema: schema_layout,
            internal_dependencies
         };
      }

      let element_view_class_name: string;
      let public_element_type: string;

      imports.add('DynamicSetOf');

      const result = strategy.get_or_generate_view_and_schema_for_type(raw_element_type_str);

      element_view_class_name = strategy.get_type_name_for_codegen(result.class_name);

      if (result.class_name.startsWith('___intr_View_')) {
         internal_dependencies.add(result.class_name);
      } else {
         imports.add(result.class_name);
      }

      if (element_type_node.kind === 'identifier') {
         imports.add(element_type_node.name);
      } else {
         imports.add(raw_element_type_str);
      }

      if (element_type_node.kind === 'identifier') {
         public_element_type = element_view_class_name;
      } else if (
         element_type_node.kind === 'generic'
         && element_type_node.name === 'fixed_arr'
      ) {
         const fa_node = element_type_node;
         const fa_element_type_node = fa_node.type_arguments[0]!;
         const fa_element_type_str = strategy.resolve_fully_qualified_type(stringify_type_node(fa_element_type_node));
         const fa_element_ts_type = PRIMITIVE_TYPE_DETAILS.get(fa_element_type_str)?.ts_type
            ?? 'any';

         let count = 0;

         if (fa_node.type_arguments[1]?.kind === 'identifier') {
            count = Number.parseInt(fa_node.type_arguments[1].name, 10) || 0;
         }

         public_element_type = `[${new Array(count).fill(fa_element_ts_type).join(', ')}]`;
      } else {
         public_element_type = element_view_class_name;
      }

      const add_override = `\
   override add(value: ${public_element_type}): this {
      const temp_view_size = ${element_view_class_name}.z_$schema.total_size;

      const temp_ptr = this.z_$allocator.allocate(
         temp_view_size,
         //
         this.constructor as IViewConstructor,
         this.z_$owner_allocation_ptr
      );

      try {
         const temp_view = new ${element_view_class_name}(
            this.z_$allocator.buffer,
            temp_ptr,
            this.z_$allocator,
            //
            this.constructor as IViewConstructor,
            this.z_$owner_allocation_ptr,
            //
            false
         );

         temp_view.z_$copy_from(value);

         super.add(temp_view);
      } finally {
         this.z_$allocator.free(temp_ptr);
      }
      
      return this;
   }\
`;

      const has_override = `\
   override has(value: ${public_element_type}): boolean {
      const temp_view_size = ${element_view_class_name}.z_$schema.total_size;

      const temp_ptr = this.z_$allocator.allocate(
         temp_view_size,
         //
         this.constructor as IViewConstructor,
         this.z_$owner_allocation_ptr
      );
      
      try {
         const temp_view = new ${element_view_class_name}(
            this.z_$allocator.buffer,
            temp_ptr,
            this.z_$allocator,
            //
            this.constructor as IViewConstructor,
            this.z_$owner_allocation_ptr,
            //
            false
         );

         temp_view.z_$copy_from(value);

         return super.has(temp_view);
      } finally {
         this.z_$allocator.free(temp_ptr);
      }
   }\
`;

      const delete_override = `\
   override delete(value: ${public_element_type}): boolean {
      const temp_view_size = ${element_view_class_name}.z_$schema.total_size;

      const temp_ptr = this.z_$allocator.allocate(
         temp_view_size,
         //
         this.constructor as IViewConstructor,
         this.z_$owner_allocation_ptr
      );
      
      try {
         const temp_view = new ${element_view_class_name}(
            this.z_$allocator.buffer,
            temp_ptr,
            this.z_$allocator,
            //
            this.constructor as IViewConstructor,
            this.z_$owner_allocation_ptr,
            //
            false
         );

         temp_view.z_$copy_from(value);

         return super.delete(temp_view);
      } finally {
         this.z_$allocator.free(temp_ptr);
      }
   }\
`;

      const code = `\
export class ${class_name} extends DynamicSetOf<${element_view_class_name}> {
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

${add_override}

${has_override}

${delete_override}
}`;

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
      const is_optional = property_layout.binary_info.is_optional;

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

      if (type_node.kind === 'generic') {
         element_type_str = stringify_type_node(type_node.type_arguments[0]!);
      } else {
         // fallback
         element_type_str = property_layout.binary_info.element_type!;
      }

      element_type_str = strategy.resolve_fully_qualified_type(element_type_str);

      const is_optional = property_layout.binary_info.is_optional;
      const view_type_info = strategy.get_or_generate_view_and_schema_for_type(effective_type);
      const view_type = strategy.get_type_name_for_codegen(view_type_info.class_name);

      let value_ts_type: string;

      if (element_type_str === 'str') {
         value_ts_type = 'string';
      } else if (PRIMITIVE_TYPES.has(element_type_str)) {
         value_ts_type = PRIMITIVE_TYPE_DETAILS.get(element_type_str)!.ts_type;
      } else {
         const element_view_info = strategy.get_or_generate_view_and_schema_for_type(element_type_str);

         value_ts_type = strategy.get_type_name_for_codegen(element_view_info.class_name);
      }

      const setter_param = is_optional
         ? `value?: Set<${value_ts_type}> | ${view_type}`
         : `value: Set<${value_ts_type}> | ${view_type}`;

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
      dest!.z_$copy_from(value);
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
      if (
         this.${prop_key_str} !== other.${prop_key_str}
         && !this.${prop_key_str}?.z_$equals?.(other.${prop_key_str})
      ) {
         return false;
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
         || value instanceof Set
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