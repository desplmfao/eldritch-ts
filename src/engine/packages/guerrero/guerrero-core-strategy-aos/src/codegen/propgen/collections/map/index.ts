'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/codegen/propgen/collections/map/index.ts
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

export class DynamicMapPropgen implements IPropertyCodegen {
   can_handle_type_node(
      strategy: ICodegenStrategy,
      //
      node: TypeNode
   ): boolean {
      return node.kind === 'generic'
         && node.name === 'map';
   }

   calculate_binary_info(
      strategy: ICodegenStrategy,
      resolver: ITypeResolver,
      //
      node: TypeNode,
      prop_metadata?: MetadataProperty,
      context_file_path?: string
   ): BinaryTypeInfo {
      let key_type: string;
      let value_type: string;

      if (node.kind === 'generic') {
         if (node.type_arguments.length !== 2) {
            throw new Error('map requires 2 arguments (key, value)');
         }

         key_type = stringify_type_node(node.type_arguments[0]!);
         value_type = stringify_type_node(node.type_arguments[1]!);
      } else {
         throw new Error(`invalid node kind ${node.kind}`);
      }

      let key_schema: SchemaLayout | undefined;
      let value_schema: SchemaLayout | undefined;

      const key_meta = strategy.registry.get_class_metadata(key_type, undefined, context_file_path ?? strategy.current_file_path);
      const is_key_enum = key_meta?.definition_type === 'enum';

      if (
         key_type !== 'str'
         && !PRIMITIVE_TYPES.has(key_type)
         && !is_key_enum
      ) {
         key_schema = strategy.get_or_generate_view_and_schema_for_type(key_type, context_file_path).schema;
      }

      if (
         value_type !== 'str'
         && !PRIMITIVE_TYPES.has(value_type)
      ) {
         value_schema = strategy.get_or_generate_view_and_schema_for_type(value_type, context_file_path).schema;
      }

      return {
         size: POINTER_SIZE,
         alignment: POINTER_SIZE,
         is_dynamic: true,
         has_dynamic_data: true,
         is_ptr: true,
         element_type: value_type,
         key_type: key_type,
         key_schema: key_schema,
         element_schema: value_schema,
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

      let key_type: string;
      let value_type: string;
      let value_type_node: TypeNode;

      if (type_to_check_parsed.kind === 'generic') {
         key_type = stringify_type_node(type_to_check_parsed.type_arguments[0]!);
         value_type = stringify_type_node(type_to_check_parsed.type_arguments[1]!);
         value_type_node = type_to_check_parsed.type_arguments[1]!;
      } else {
         // fallback
         key_type = property_layout.binary_info.key_type!;
         value_type = property_layout.binary_info.element_type!;
         value_type_node = new TypeParser(value_type).parse();
      }

      const key_type_resolved = strategy.resolve_fully_qualified_type(key_type);
      const value_type_resolved = strategy.resolve_fully_qualified_type(value_type);

      const key_meta = strategy.registry.get_class_metadata(key_type_resolved, undefined, strategy.current_file_path);
      const is_key_enum = key_meta?.definition_type === 'enum';

      const imports = new Set<string>();

      imports.add('POINTER_SIZE');
      imports.add('IViewConstructor');
      imports.add('TlsfAllocator');
      imports.add('PrimitiveView');

      if (key_type_resolved === 'str') {
         if (value_type_resolved === 'str') {
            imports.add('DynamicMapStringString');
         } else if (PRIMITIVE_TYPES.has(value_type_resolved)) {
            imports.add('DynamicMapStringPrimitive');
            imports.add('DynamicString');
            imports.add('IMemoryViews');
         } else {
            imports.add('DynamicMapStringOf');

            const view_info = strategy.get_or_generate_view_and_schema_for_type(value_type_resolved);
            imports.add(strategy.get_type_name_for_codegen(view_info.class_name));

            if (value_type_node.kind === 'identifier') {
               imports.add(value_type_node.name);
            } else {
               imports.add(value_type_resolved);
            }
         }
      } else if (PRIMITIVE_TYPES.has(key_type_resolved) || is_key_enum) {
         if (is_key_enum) {
            imports.add(key_type);
         }

         imports.add('IMemoryViews');

         if (value_type_resolved === 'str') {
            imports.add('DynamicMapPrimitiveString');
            imports.add('DynamicString');
         } else if (PRIMITIVE_TYPES.has(value_type_resolved)) {
            imports.add('DynamicMapPrimitivePrimitive');
         } else {
            imports.add('DynamicMapPrimitiveOf');

            const view_info = strategy.get_or_generate_view_and_schema_for_type(value_type_resolved);
            imports.add(strategy.get_type_name_for_codegen(view_info.class_name));

            if (value_type_node.kind === 'identifier') {
               imports.add(value_type_node.name);
            } else {
               imports.add(value_type_resolved);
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
         && type_node.name === 'map';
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
      const map_node = type_node as GenericTypeNode;
      const key_type_node = map_node.type_arguments[0]!;
      const value_type_node = map_node.type_arguments[1]!;
      const raw_key_type_str = stringify_type_node(key_type_node);
      const raw_value_type_str = stringify_type_node(value_type_node);

      const key_type_str = strategy.resolve_fully_qualified_type(raw_key_type_str);
      const value_type_str = strategy.resolve_fully_qualified_type(raw_value_type_str);

      const internal_dependencies = new Set<string>();

      const key_schema_result = strategy.get_or_generate_view_and_schema_for_type(raw_key_type_str);

      if (key_schema_result.class_name.startsWith('___intr_View_')) {
         internal_dependencies.add(key_schema_result.class_name);
      }

      const value_schema_result = strategy.get_or_generate_view_and_schema_for_type(raw_value_type_str);

      if (value_schema_result.class_name.startsWith('___intr_View_')) {
         internal_dependencies.add(value_schema_result.class_name);
      }

      const schema_layout: SchemaLayout = {
         class_name: class_name,
         total_size: POINTER_SIZE,
         alignment: POINTER_SIZE,
         has_dynamic_data: true,
         properties: [
            {
               property_key: 'keys',
               order: 0,
               type: raw_key_type_str,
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
                  is_dynamic: true,
                  has_dynamic_data: true,
                  key_type: raw_key_type_str,
                  key_schema: key_schema_result.schema
               }
            },
            {
               property_key: 'values',
               order: 1,
               type: raw_value_type_str,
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
                  is_dynamic: true,
                  has_dynamic_data: true,
                  element_type: raw_value_type_str,
                  element_schema: value_schema_result.schema
               }
            }
         ]
      };

      if (key_type_str === 'str') {
         const result = this.z_$generate_string_key_standalone_class(strategy, class_name, value_type_node, value_type_str, schema_layout);
         result.internal_dependencies = internal_dependencies;

         return result;
      }

      const key_meta = strategy.registry.get_class_metadata(raw_key_type_str, undefined, strategy.current_file_path);
      const is_key_enum = key_meta?.definition_type === 'enum';

      if (PRIMITIVE_TYPES.has(key_type_str) || is_key_enum) {
         const result = this.z_$generate_primitive_key_standalone_class(strategy, class_name, raw_key_type_str, value_type_node, value_type_str, schema_layout);

         result.internal_dependencies = internal_dependencies;

         return result;
      }

      throw new Error(`maps with key type '${raw_key_type_str}' (resolved: '${key_type_str}') are not yet supported`);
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

      let key_type: string;
      let value_type: string;

      if (
         type_node.kind === 'generic'
         && type_node.name === 'map'
      ) {
         key_type = strategy.resolve_fully_qualified_type(stringify_type_node(type_node.type_arguments[0]!));
         value_type = strategy.resolve_fully_qualified_type(stringify_type_node(type_node.type_arguments[1]!));
      } else {
         // fallback
         key_type = property_layout.binary_info.key_type!;
         value_type = property_layout.binary_info.element_type!;
      }

      const is_optional = property_layout.binary_info.is_optional;

      const view_type_info = strategy.get_or_generate_view_and_schema_for_type(effective_type);
      const view_type = strategy.get_type_name_for_codegen(view_type_info.class_name);

      const key_meta = strategy.registry.get_class_metadata(key_type, undefined, strategy.current_file_path);
      const is_key_enum = key_meta?.definition_type === 'enum';

      const key_ts_type = is_key_enum
         ? strategy.get_type_name_for_codegen(key_type)
         : (PRIMITIVE_TYPES.has(key_type)
            ? PRIMITIVE_TYPE_DETAILS.get(key_type)!.ts_type
            : 'string');

      let value_ts_type: string;

      if (PRIMITIVE_TYPES.has(value_type)) {
         value_ts_type = PRIMITIVE_TYPE_DETAILS.get(value_type)!.ts_type;
      } else if (value_type === 'str') {
         value_ts_type = 'string';
      } else {
         const element_type_str = stringify_type_node(
            type_node.kind === 'generic'
               ? type_node.type_arguments[1]!
               : new TypeParser(value_type).parse()
         );

         const element_view_info = strategy.get_or_generate_view_and_schema_for_type(element_type_str);

         value_ts_type = strategy.get_type_name_for_codegen(element_view_info.class_name);
      }

      const setter_param = is_optional
         ? `value?: Map<${key_ts_type}, ${value_ts_type}> | ${view_type}`
         : `value: Map<${key_ts_type}, ${value_ts_type}> | ${view_type}`;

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
         || value instanceof Map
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

   z_$generate_string_key_standalone_class(
      strategy: ICodegenStrategy,
      //
      class_name: string,
      value_type_node: TypeNode,
      value_type_str: string,
      schema_layout: SchemaLayout
   ): {
      code: string;
      imports: Set<string>;
      schema: SchemaLayout;
      internal_dependencies: Set<string>;
   } {
      const imports = new Set<string>([
         'SchemaLayout',
         'POINTER_SIZE',
         'IViewConstructor',
         'Pointer',
         'TlsfAllocator'
      ]);

      const internal_dependencies = new Set<string>();

      const value_info = strategy.resolver.resolve(value_type_str, false, undefined, strategy.current_file_path).binary_type_info;

      const is_val_ref = value_info.is_ptr
         && !value_info.has_dynamic_data;

      const schema_code = generate_schema_layout_code(strategy, schema_layout);

      if (value_type_str === 'str') {
         imports.add('DynamicMapStringString');

         const code = `\
export class ${class_name} extends DynamicMapStringString  {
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

      if (PRIMITIVE_TYPES.has(value_type_str)) {
         imports.add('DynamicMapStringPrimitive');
         imports.add('DynamicString');
         imports.add('PrimitiveView');
         imports.add('IMemoryViews');

         const details = PRIMITIVE_TYPE_DETAILS.get(value_type_str)!;
         const ts_type = details.ts_type;
         const view_helper_info = strategy.get_or_generate_view_and_schema_for_type(value_type_str);
         const view_helper_name = strategy.get_type_name_for_codegen(view_helper_info.class_name);
         internal_dependencies.add(view_helper_info.class_name);

         const code = `\
export class ${class_name} extends DynamicMapStringPrimitive<${ts_type}, ${view_helper_name}> {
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

   get z_$value_size(): number {
      return ${details.size};
   }

   get z_$value_alignment(): number {
      return ${details.alignment};
   }

   z_$read_value(b: IMemoryViews, o: Pointer): ${ts_type} {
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

   z_$write_value(b: IMemoryViews, o: Pointer, v: ${ts_type}) {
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
}\
`;
         return {
            code,
            imports,
            schema: schema_layout,
            internal_dependencies
         };
      }

      const raw_value_type_str = stringify_type_node(value_type_node);
      const result = strategy.get_or_generate_view_and_schema_for_type(raw_value_type_str);
      const value_view_class_name = strategy.get_type_name_for_codegen(result.class_name);

      if (result.class_name.startsWith('___intr_View_')) {
         internal_dependencies.add(result.class_name);
      } else {
         imports.add(result.class_name);
      }

      imports.add('DynamicMapStringOf');

      if (value_type_node.kind === 'identifier') {
         imports.add(value_type_node.name);
      } else {
         imports.add(raw_value_type_str);
      }

      let overrides = '';

      if (is_val_ref) {
         const target_type_str = value_info.element_type!;
         const target_ts_type = PRIMITIVE_TYPE_DETAILS.get(strategy.resolve_fully_qualified_type(target_type_str))?.ts_type
            ?? strategy.get_type_name_for_codegen(target_type_str);

         if (!PRIMITIVE_TYPES.has(target_type_str)) {
            imports.add(target_type_str);
         }

         overrides = `
   z_$read_public_value_from_slot(
      slot_ptr: Pointer,
      slot_idx: number
   ): ${target_ts_type} | undefined {
      return this.z_$get_internal_value_view_from_slot(slot_ptr, slot_idx, false)?.value;
   }

   z_$write_public_value_to_slot(
      slot_ptr: Pointer,
      slot_idx: number,
      //
      value: ${target_ts_type}
   ): void {
      const view = this.z_$get_internal_value_view_from_slot(slot_ptr, slot_idx, false);

      if (view) {
         view.value = value;
      }
   }
`;
      }

      const code = `\
export class ${class_name} extends DynamicMapStringOf<${value_view_class_name}> {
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
         ${value_view_class_name},
         //
         ...args
      );
   }

${overrides}
}`;
      return {
         code,
         imports,
         schema: schema_layout,
         internal_dependencies
      };
   }

   z_$generate_primitive_key_standalone_class(
      strategy: ICodegenStrategy,
      //
      class_name: string,
      key_type_str: string,
      value_type_node: TypeNode,
      value_type_str: string,
      schema_layout: SchemaLayout
   ): {
      code: string;
      imports: Set<string>;
      schema: SchemaLayout;
      internal_dependencies: Set<string>;
   } {
      const imports = new Set<string>([
         'SchemaLayout',
         'POINTER_SIZE',
         'IViewConstructor',
         'Pointer',
         'TlsfAllocator'
      ]);

      const internal_dependencies = new Set<string>();

      imports.add('PrimitiveView');

      const key_meta = strategy.registry.get_class_metadata(key_type_str, undefined, strategy.current_file_path);
      const is_key_enum = key_meta?.definition_type === 'enum';

      let key_primitive_type = key_type_str;

      if (is_key_enum) {
         const resolved = strategy.resolver.resolve(key_type_str);
         const size = resolved.binary_type_info.size;

         key_primitive_type = size === 1
            ? 'u8'
            : size === 2
               ? 'u16'
               : 'u32';
      }

      const key_details = PRIMITIVE_TYPE_DETAILS.get(key_primitive_type)!;
      const key_ts_type = is_key_enum ? strategy.get_type_name_for_codegen(key_type_str) : key_details.ts_type;
      const key_view_info = strategy.get_or_generate_view_and_schema_for_type(key_primitive_type);
      const key_view_name = strategy.get_type_name_for_codegen(key_view_info.class_name);
      internal_dependencies.add(key_view_info.class_name);

      const value_info = strategy.resolver.resolve(value_type_str, false, undefined, strategy.current_file_path).binary_type_info;

      const is_val_ref = value_info.is_ptr
         && !value_info.has_dynamic_data;

      const schema_code = generate_schema_layout_code(strategy, schema_layout);

      const hash_logic = key_ts_type === 'bigint'
         ? `\
      const upper = Number((key >> 32n) & 0xFFFFFFFFn);
      const lower = Number(key & 0xFFFFFFFFn);
      
      return (upper ^ lower) | 0;\
`
         : `\
      return Number(key) | 0;\
`;

      if (value_type_str === 'str') {
         imports.add('DynamicMapPrimitiveString');
         imports.add('DynamicString');
         imports.add('IMemoryViews');

         const code = `\
export class ${class_name} extends DynamicMapPrimitiveString<${key_ts_type}, ${key_view_name}> {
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
         ${key_view_name},
         DynamicString,
         //
         ...args
      );
   }

   get z_$key_size(): number {
      return ${key_details.size};
   }

   get z_$key_alignment(): number {
      return ${key_details.alignment};
   }

   z_$read_key(b: IMemoryViews, o: Pointer): ${key_ts_type} {
      return new ${key_view_name}(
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

   z_$write_key(b: IMemoryViews, o: Pointer, v: ${key_ts_type}) {
      new ${key_view_name}(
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

   z_$hash_key(key: ${key_ts_type}): number {
${hash_logic}
   }
}`;
         return {
            code,
            imports,
            schema: schema_layout,
            internal_dependencies
         };
      }

      if (PRIMITIVE_TYPES.has(value_type_str)) {
         imports.add('DynamicMapPrimitivePrimitive');
         imports.add('IMemoryViews');

         const value_details = PRIMITIVE_TYPE_DETAILS.get(value_type_str)!;
         const value_ts_type = value_details.ts_type;
         const value_view_info = strategy.get_or_generate_view_and_schema_for_type(value_type_str);
         const value_view_name = strategy.get_type_name_for_codegen(value_view_info.class_name);

         internal_dependencies.add(value_view_info.class_name);

         const code = `\
export class ${class_name} extends DynamicMapPrimitivePrimitive<${key_ts_type}, ${key_view_name}, ${value_ts_type}, ${value_view_name}> {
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
         ${key_view_name},
         ${value_view_name},
         //
         ...args
      );
   }

   get z_$key_size(): number {
      return ${key_details.size};
   }

   get z_$key_alignment(): number {
      return ${key_details.alignment};
   }

   z_$read_key(b: IMemoryViews, o: Pointer): ${key_ts_type} {
      return new ${key_view_name}(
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

   z_$write_key(b: IMemoryViews, o: Pointer, v: ${key_ts_type}) {
      new ${key_view_name}(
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

   z_$hash_key(key: ${key_ts_type}): number {
${hash_logic}
   }

   get z_$value_size(): number {
      return ${value_details.size};
   }

   get z_$value_alignment(): number {
      return ${value_details.alignment};
   }

   z_$read_value(b: IMemoryViews, o: Pointer): ${value_ts_type} {
      return new ${value_view_name}(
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

   z_$write_value(b: IMemoryViews, o: Pointer, v: ${value_ts_type}) {
      new ${value_view_name}(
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
}`;
         return {
            code,
            imports,
            schema: schema_layout,
            internal_dependencies
         };
      }

      imports.add('DynamicMapPrimitiveOf');
      const raw_value_type_str = stringify_type_node(value_type_node);
      const result = strategy.get_or_generate_view_and_schema_for_type(raw_value_type_str);
      const value_view_class_name = strategy.get_type_name_for_codegen(result.class_name);

      if (result.class_name.startsWith('___intr_View_')) {
         internal_dependencies.add(result.class_name);
      } else {
         imports.add(result.class_name);
      }

      if (value_type_node.kind === 'identifier') {
         imports.add(value_type_node.name);
      } else {
         imports.add(raw_value_type_str);
      }

      let overrides = '';

      if (is_val_ref) {
         const target_type_str = value_info.element_type!;
         const target_ts_type = PRIMITIVE_TYPE_DETAILS.get(strategy.resolve_fully_qualified_type(target_type_str))?.ts_type
            ?? strategy.get_type_name_for_codegen(target_type_str);

         if (!PRIMITIVE_TYPES.has(target_type_str)) {
            imports.add(target_type_str);
         }

         overrides = `
   z_$read_public_value_from_slot(
      slot_ptr: Pointer,
      slot_idx: number
   ): ${target_ts_type} | undefined {
      return this.z_$get_internal_value_view_from_slot(slot_ptr, slot_idx, false)?.value;
   }

   z_$write_public_value_to_slot(
      slot_ptr: Pointer,
      slot_idx: number,
      //
      value: ${target_ts_type}
   ): void {
      const view = this.z_$get_internal_value_view_from_slot(slot_ptr, slot_idx, false);

      if (view) {
         view.value = value;
      }
   }
`;
      }

      const code = `\
export class ${class_name} extends DynamicMapPrimitiveOf<${key_ts_type}, ${key_view_name}, ${value_view_class_name}> {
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
         ${key_view_name},
         ${value_view_class_name},
         //
         ...args
      );
   }

   get z_$key_size(): number {
      return ${key_details.size};
   }

   get z_$key_alignment(): number {
      return ${key_details.alignment};
   }

   z_$read_key(b: IMemoryViews, o: Pointer): ${key_ts_type} {
      return new ${key_view_name}(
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

   z_$write_key(b: IMemoryViews, o: Pointer, v: ${key_ts_type}) {
      new ${key_view_name}(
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

   z_$hash_key(key: ${key_ts_type}): number {
${hash_logic}
   }

${overrides}
}`;
      return {
         code,
         imports,
         schema: schema_layout,
         internal_dependencies
      };
   }
}