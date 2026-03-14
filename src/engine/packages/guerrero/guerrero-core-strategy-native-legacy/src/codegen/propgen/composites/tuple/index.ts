'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/src/codegen/propgen/composites/tuple/index.ts
 */

import type { PropertyLayout, SchemaLayout, BinaryTypeInfo, MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TupleTypeNode, TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';
import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { TypeParser, stringify_type_node } from '@eldritch-engine/guerrero-core/layout/parser';
import { generate_schema_layout_code } from '@eldritch-engine/guerrero-core/utils/schema';
import { get_effective_property_type } from '@eldritch-engine/guerrero-core/codegen/utils';

import { POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { NATIVE_PRIMITIVE_TYPE_DETAILS } from '@self/metadata';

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
         throw new Error('TuplePropgen expects tuple node');
      }

      const element_schemas: SchemaLayout[] = [];
      let has_dynamic_data = false;

      for (const element of node.element_types) {
         const type_str = stringify_type_node(element);
         const resolved = resolver.resolve(type_str, false, undefined, context_file_path);

         if (resolved.binary_type_info.has_dynamic_data) {
            has_dynamic_data = true;
         }

         if (resolved.schema_layout) {
            element_schemas.push(resolved.schema_layout);
         }
      }

      return {
         size: POINTER_SIZE,
         alignment: POINTER_SIZE,
         is_tuple: true,
         is_ptr: true,
         is_dynamic: true,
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

   get_required_imports(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): Set<string> {
      const type_to_check = get_effective_property_type(property_layout);
      const type_to_check_parsed = new TypeParser(type_to_check).parse() as TupleTypeNode;

      const imports = new Set<string>([
         'hash_djb2',
         'deep_hash'
      ]);

      for (const element_type of type_to_check_parsed.element_types) {
         if (element_type.kind === 'identifier') {
            imports.add(element_type.name);
         }
      }

      if (property_layout.use_deep_equality) {
         const type_name = strategy.get_type_name_for_codegen(type_to_check, undefined);
         strategy.get_or_generate_view_and_schema_for_type(type_to_check, undefined, { use_deep_equality: true });

         imports.add(type_name + '_deep');
         imports.add('deep_equal');
      }

      return imports;
   }

   generate_private_view_field(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): string | undefined {
      const prop_key_str = String(property_layout.property_key);

      let type_annotation = 'any[]';

      if (property_layout.use_deep_equality) {
         const type_to_check = get_effective_property_type(property_layout);
         const type_info = strategy.get_or_generate_view_and_schema_for_type(type_to_check, undefined, { use_deep_equality: true });

         type_annotation = strategy.get_type_name_for_codegen(type_info.class_name);
      } else {
         const type_to_check = get_effective_property_type(property_layout);
         const node = new TypeParser(type_to_check).parse() as TupleTypeNode;
         const types = node.element_types.map(el => this.z_$get_native_type_str(strategy, el)).join(', ');

         type_annotation = `[${types}]`;
      }

      return `\
   z_$${prop_key_str}: ${type_annotation};
`;
   }

   generate_getter(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const prop_key_str = String(property_layout.property_key);

      let return_type = 'any[]';

      if (property_layout.use_deep_equality) {
         const type_to_check = get_effective_property_type(property_layout);
         const type_info = strategy.get_or_generate_view_and_schema_for_type(type_to_check, undefined, { use_deep_equality: true });

         return_type = strategy.get_type_name_for_codegen(type_info.class_name);
      } else {
         const type_to_check = get_effective_property_type(property_layout);

         const node = new TypeParser(type_to_check).parse() as TupleTypeNode;
         const types = node.element_types.map(el => this.z_$get_native_type_str(strategy, el)).join(', ');

         return_type = `[${types}]`;
      }

      const mw_start = strategy.generate_middleware_from_type('generate_getter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_getter_after_safety_check', property_layout, class_name);
      const mw_br = strategy.generate_middleware_from_type('generate_getter_before_return', property_layout, class_name);

      return `\
   get ${prop_key_str}(): ${return_type} {
${mw_start}
${mw_asc}
      const result = this.z_$${prop_key_str};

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
      const type_to_check = get_effective_property_type(property_layout);

      const mw_start = strategy.generate_middleware_from_type('generate_setter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_setter_after_safety_check', property_layout, class_name);
      const mw_ba = strategy.generate_middleware_from_type('generate_setter_before_assignment', property_layout, class_name);
      const mw_end = strategy.generate_middleware_from_type('generate_setter_end', property_layout, class_name);

      let assignment_logic = `this.z_$${prop_key_str} = value;`;
      let param_type = 'any[]';

      if (property_layout.use_deep_equality) {
         const type_info = strategy.get_or_generate_view_and_schema_for_type(type_to_check, undefined, { use_deep_equality: true });
         const deep_class_name = strategy.get_type_name_for_codegen(type_info.class_name);

         param_type = 'any[]';

         assignment_logic = `
      if (value instanceof ${deep_class_name}) {
         this.z_$${prop_key_str} = value;
      } else {
         const deep_wrapper = new ${deep_class_name}();

         for(let i=0; i<value.length; i++) {
            // @ts-expect-error
            deep_wrapper[i] = value[i];
         }

         this.z_$${prop_key_str} = deep_wrapper;
      }
`;
      } else {
         const node = new TypeParser(type_to_check).parse() as TupleTypeNode;
         const types = node.element_types.map(el => this.z_$get_native_type_str(strategy, el)).join(', ');

         param_type = `[${types}]`;
      }

      return `\
   ${setter_access} ${prop_key_str}(value: ${param_type}) {
${mw_start}
${mw_asc}

${mw_ba}
      ${assignment_logic}
${mw_end}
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
      const is_optional = property_layout.binary_info.is_optional;

      let hash_call: string;

      if (is_optional) {
         hash_call = `(this.${prop_key_str}?.z_$hash?.() ?? deep_hash(this.${prop_key_str}))`;
      } else {
         if (property_layout.use_deep_equality) {
            hash_call = `this.${prop_key_str}.z_$hash()`;
         } else {
            hash_call = `deep_hash(this.${prop_key_str})`;
         }
      }

      return `\
      hash = (Math.imul(31, hash) + ${hash_call}) | 0;\
`;
   }

   generate_equals_statement(
      strategy: ICodegenStrategy,
      property_layout: PropertyLayout,
      class_name: string
   ): string | undefined {
      const prop_key_str = String(property_layout.property_key);

      const deep_eq_check = property_layout.use_deep_equality
         ? `\
         && !deep_equal(this.${prop_key_str}, other.${prop_key_str})\
`
         : '';

      return `\
      if (
         this.${prop_key_str} !== other.${prop_key_str}
         && !this.${prop_key_str}?.z_$equals?.(other.${prop_key_str})${deep_eq_check}
      ) {
         return false;
      }\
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
      return;
   }

   can_handle_as_standalone(
      type_node: TypeNode
   ): boolean {
      return type_node.kind === 'tuple';
   }

   generate_standalone_view_class(
      strategy: ICodegenStrategy,
      //
      type_node: TypeNode,
      class_name: string,
      options?: { use_deep_equality?: boolean; }
   ): {
      code: string;
      imports: Set<string>;
      schema: SchemaLayout;
      internal_dependencies: Set<string>;
   } {
      const tuple_node = type_node as TupleTypeNode;
      const imports = new Set([
         'SchemaLayout',
         'POINTER_SIZE',
         'hash_djb2',
         'deep_hash'
      ]);

      if (options?.use_deep_equality) {
         imports.add('deep_equal');
      }

      const internal_dependencies = new Set<string>();

      let has_dynamic = false;
      const element_schemas: SchemaLayout[] = [];
      let total_size = 0;
      let max_align = 1;

      for (const el of tuple_node.element_types) {
         const type_str = stringify_type_node(el);
         const resolved = strategy.resolver.resolve(type_str);

         if (resolved.binary_type_info.has_dynamic_data) {
            has_dynamic = true;
         }

         if (resolved.schema_layout) {
            element_schemas.push(resolved.schema_layout);
         }

         const align = resolved.binary_type_info.alignment;

         total_size = (total_size + (align - 1)) & ~(align - 1);
         total_size += resolved.binary_type_info.size;
         max_align = Math.max(max_align, align);

         if (el.kind === 'identifier') {
            const view_info = strategy.get_or_generate_view_and_schema_for_type(type_str);

            if (view_info.class_name.startsWith('___intr_')) {
               internal_dependencies.add(view_info.class_name);
            }

            imports.add(el.name);
         }
      }

      total_size = (total_size + (max_align - 1)) & ~(max_align - 1);

      const schema: SchemaLayout = {
         class_name: class_name,
         total_size: total_size,
         alignment: max_align,
         has_dynamic_data: has_dynamic,
         properties: []
      };

      const schema_code = generate_schema_layout_code(strategy, schema);

      if (options?.use_deep_equality) {
         const base_view = strategy.get_or_generate_view_and_schema_for_type(stringify_type_node(type_node), undefined, { use_deep_equality: false });
         const base_class_name = strategy.get_type_name_for_codegen(base_view.class_name);

         if (base_view.class_name.startsWith('___intr_')) {
            internal_dependencies.add(base_view.class_name);
         } else {
            imports.add(base_class_name);
         }

         const code = `\
export class ${class_name} extends ${base_class_name} {
   static readonly z_$schema: SchemaLayout = ${schema_code};

   z_$hash(): number {
      let hash = 17;

      for (let i = 0; i < this.length; i++) {
         const item = this[i];

         hash = (Math.imul(31, hash) + (item?.z_$hash?.() ?? deep_hash(item))) | 0;
      }

      return hash;
   }

   z_$equals(other: any): boolean {
      if (
         !Array.isArray(other)
         || this.length !== other.length
      ) {
         return false;
      }

      for (let i = 0; i < this.length; i++) {
         const a = this[i];
         const b = other[i];

         if (a !== b) {
            if (
               !a?.z_$equals?.(b)
               && !deep_equal(a, b)
            ) {
               return false;
            }
         }
      }

      return true;
   }
}
`;
         return {
            code,
            imports,
            schema,
            internal_dependencies
         };
      }

      const init_values = tuple_node.element_types.map(
         (el) => {
            const str = stringify_type_node(el);

            if (NATIVE_PRIMITIVE_TYPE_DETAILS.has(str)) {
               const d = NATIVE_PRIMITIVE_TYPE_DETAILS.get(str)!;

               if (d.ts_type === 'boolean') {
                  return 'false';
               }

               if (d.ts_type === 'bigint') {
                  return '0n';
               }

               return '0';
            }

            if (str === 'str') {
               return `''`;
            }

            if (el.kind === 'identifier') {
               const type_name = strategy.get_type_name_for_codegen(el.name);

               return `new ${type_name}()`;
            }

            return 'undefined';
         }
      );

      const code = `\
export class ${class_name} extends Array {
   static readonly z_$schema: SchemaLayout = ${schema_code};
   
   constructor() {
      super(${tuple_node.element_types.length});

      ${init_values.map((v, i) => `this[${i}] = ${v};`).join('\n      ')}
   }

   z_$hash(): number {
      let hash = 17;

      for (let i = 0; i < this.length; i++) {
         const item = this[i];
         const item_hash = item?.z_$hash?.() ?? deep_hash(item);
         hash = (Math.imul(31, hash) + item_hash) | 0;
      }

      return hash;
   }

   z_$equals(other: any): boolean {
      if (this === other) {
         return true;
      }

      if (
         !Array.isArray(other)
         || this.length !== other.length
      ) {
         return false;
      }

      for (let i = 0; i < this.length; i++) {
         const a = this[i];
         const b = other[i];

         if (a !== b) {
            if (
               !a?.z_$equals?.(b)
            ) {
               return false;
            }
         }
      }

      return true;
   }
}\
`;

      return {
         code,
         imports,
         schema,
         internal_dependencies
      };
   }

   z_$get_native_type_str(
      strategy: ICodegenStrategy,
      //
      node: TypeNode
   ): string {
      const type_str = stringify_type_node(node);

      if (NATIVE_PRIMITIVE_TYPE_DETAILS.has(type_str)) {
         return NATIVE_PRIMITIVE_TYPE_DETAILS.get(type_str)!.ts_type;
      }

      if (type_str === 'str') {
         return 'string';
      }

      if (node.kind === 'array') {
         return `${this.z_$get_native_type_str(strategy, node.element_type)}[]`;
      }

      if (node.kind === 'identifier') {
         return strategy.get_type_name_for_codegen(node.name);
      }

      return 'any';
   }
}