'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/src/codegen/propgen/collections/array/dynamic/index.ts
 */

import type { PropertyLayout, SchemaLayout, BinaryTypeInfo, MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { TypeParser, stringify_type_node } from '@eldritch-engine/guerrero-core/layout/parser';
import { get_effective_property_type } from '@eldritch-engine/guerrero-core/codegen/utils';
import { generate_schema_layout_code } from '@eldritch-engine/guerrero-core/utils/schema';

import { NATIVE_PRIMITIVE_TYPE_DETAILS } from '@self/metadata';

export class DynamicArrayPropgen implements IPropertyCodegen {
   can_handle_type_node(
      strategy: ICodegenStrategy,
      //
      node: TypeNode
   ): boolean {
      if (node.kind === 'array') {
         return true;
      }

      if (node.kind === 'generic') {
         return node.name === 'arr'
            || node.name === 'fixed_arr';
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
      let element_count: number | undefined;

      if (node.kind === 'array') {
         element_type_node = node.element_type;
      } else if (node.kind === 'generic') {
         element_type_node = node.type_arguments[0]!;

         if (node.name === 'fixed_arr') {
            const count_arg = node.type_arguments[1];

            if (
               count_arg
               && count_arg.kind === 'identifier'
            ) {
               const val = Number.parseInt(count_arg.name, 10);

               if (!Number.isNaN(val)) {
                  element_count = val;
               }
            }
         }
      } else {
         throw new Error(`DynamicArrayPropgen: unexpected node kind ${node.kind}`);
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

      if (element_count != null) {
         return {
            size: element_info.size * element_count,
            alignment: element_info.alignment,
            element_type: element_type_str,
            element_count: element_count,
            is_nested_struct: element_info.is_nested_struct,
            has_dynamic_data: element_info.has_dynamic_data,
            element_schema: element_schema,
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
      const pl_binary_info = property_layout.binary_info;

      if (
         pl_binary_info.element_type != null
         && pl_binary_info.key_type == null
      ) {
         return true;
      }

      const type_to_check = get_effective_property_type(property_layout);
      const type_to_check_parsed = new TypeParser(type_to_check).parse();

      return this.can_handle_type_node(strategy, type_to_check_parsed);
   }

   get_required_imports(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): Set<string> {
      const type_to_check = get_effective_property_type(property_layout);
      const node = new TypeParser(type_to_check).parse();
      const imports = new Set<string>();

      let element_type_node: TypeNode | undefined;

      if (node.kind === 'array') {
         element_type_node = node.element_type;
      }

      else if (node.kind === 'generic') {
         element_type_node = node.type_arguments[0];
      }

      if (
         element_type_node
         && element_type_node.kind === 'identifier'
      ) {
         imports.add(element_type_node.name);
      }

      imports.add('hash_djb2');
      imports.add('deep_hash');
      imports.add('deep_clone');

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
      property_layout: PropertyLayout
   ): string | undefined {
      const prop_key_str = String(property_layout.property_key);
      let type_annotation = 'any[]';

      if (property_layout.use_deep_equality) {
         const type_to_check = get_effective_property_type(property_layout);
         const type_info = strategy.get_or_generate_view_and_schema_for_type(type_to_check, undefined, { use_deep_equality: true });
         type_annotation = strategy.get_type_name_for_codegen(type_info.class_name);
      }

      return `\
   z_$${prop_key_str}: ${type_annotation};\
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
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const setter_access = property_layout.read_only
         ? 'private set'
         : 'set';

      const prop_key_str = String(property_layout.property_key);

      const mw_start = strategy.generate_middleware_from_type('generate_setter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_setter_after_safety_check', property_layout, class_name);
      const mw_ba = strategy.generate_middleware_from_type('generate_setter_before_assignment', property_layout, class_name);
      const mw_end = strategy.generate_middleware_from_type('generate_setter_end', property_layout, class_name);

      let assignment_logic = `this.z_$${prop_key_str} = value;`;

      if (property_layout.use_deep_equality) {
         const type_to_check = get_effective_property_type(property_layout);
         const type_info = strategy.get_or_generate_view_and_schema_for_type(type_to_check, undefined, { use_deep_equality: true });
         const deep_class_name = strategy.get_type_name_for_codegen(type_info.class_name);

         assignment_logic = `
      if (value instanceof ${deep_class_name}) {
         this.z_$${prop_key_str} = value;
      } else {
         const deep_wrapper = new ${deep_class_name}();

         // @ts-expect-error
         deep_wrapper.push(...value);

         this.z_$${prop_key_str} = deep_wrapper;
      }
`;
      }

      return `\
   ${setter_access} ${prop_key_str}(value: any[]) {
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

   can_handle_as_standalone(
      type_node: TypeNode
   ): boolean {
      if (type_node.kind === 'array') {
         return true;
      }

      if (type_node.kind === 'generic') {
         return type_node.name === 'arr'
            || type_node.name === 'fixed_arr';
      }

      return false;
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
      const imports = new Set<string>([
         'SchemaLayout',
         'hash_djb2',
         'deep_hash',
         'deep_clone'
      ]);

      if (options?.use_deep_equality) {
         imports.add('deep_equal');
      }

      const internal_dependencies = new Set<string>();

      let element_type_node: TypeNode;
      let is_fixed = false;
      let fixed_count = 0;

      if (type_node.kind === 'array') {
         element_type_node = type_node.element_type;
      } else if (type_node.kind === 'generic') {
         element_type_node = type_node.type_arguments[0]!;

         if (type_node.name === 'fixed_arr') {
            is_fixed = true;

            const count_node = type_node.type_arguments[1];

            if (
               count_node
               && count_node.kind === 'identifier'
            ) {
               const val = Number.parseInt(count_node.name, 10);

               if (!Number.isNaN(val)) {
                  fixed_count = val;
               }
            }
         }
      } else {
         throw new Error('DynamicArrayPropgen: invalid standalone node');
      }

      const element_type_str = stringify_type_node(element_type_node);
      const element_info = strategy.resolver.resolve(element_type_str);

      if (element_type_node.kind === 'identifier') {
         const view_info = strategy.get_or_generate_view_and_schema_for_type(element_type_str);

         if (view_info.class_name.startsWith('___intr_View_')) {
            internal_dependencies.add(view_info.class_name);
         }

         imports.add(element_type_node.name);
      }

      const schema: SchemaLayout = {
         class_name: class_name,
         total_size: is_fixed
            ? element_info.binary_type_info.size * fixed_count
            : POINTER_SIZE,
         alignment: element_info.binary_type_info.alignment,
         has_dynamic_data: !is_fixed
            || (element_info.binary_type_info.has_dynamic_data ?? false),
         properties: []
      };

      const schema_code = generate_schema_layout_code(strategy, schema);

      const has_method = `\
   has(index: number): boolean {
      return index >= 0
         && index < this.length;
   }
`;

      const delete_method = is_fixed
         ? `\
   delete(index: number): boolean {
      return false;
   }
`
         : `\
   delete(index: number): boolean {
      if (this.has(index)) {
         this.splice(index, 1);
         return true;
      }

      return false;
   }
`;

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

   ${has_method}
   ${delete_method}

   z_$hash(): number {
      let hash = 17;

      for (const item of this) {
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

      let constructor_body = 'super();';
      let element_ctor_string = 'undefined';

      const meta = strategy.registry.get_class_metadata(element_type_str, undefined, strategy.current_file_path);
      const is_enum = meta?.definition_type === 'enum';

      if (
         NATIVE_PRIMITIVE_TYPE_DETAILS.has(element_type_str)
         || is_enum
      ) {
         if (!is_enum) {
            const details = NATIVE_PRIMITIVE_TYPE_DETAILS.get(element_type_str)!;

            if (details.ts_type === 'boolean') {
               element_ctor_string = 'false';
            } else if (details.ts_type === 'bigint') {
               element_ctor_string = '0n';
            } else {
               element_ctor_string = '0';
            }
         } else if (
            meta?.enum_members
            && meta.enum_members.length > 0
         ) {
            element_ctor_string = `${meta.enum_members[0]?.value}`;
         } else {
            element_ctor_string = '0';
         }
      } else if (element_type_str === 'str') {
         element_ctor_string = "''";
      } else {
         if (meta?.definition_type === 'struct') {
            if (element_type_node.kind === 'identifier') {
               const type_name_for_code = strategy.get_type_name_for_codegen(element_type_node.name, element_type_node.path);

               element_ctor_string = `new ${type_name_for_code}()`;
            }
         } else if (!NATIVE_PRIMITIVE_TYPE_DETAILS.has(element_type_str)) {
            const view_info = strategy.get_or_generate_view_and_schema_for_type(element_type_str);
            const type_name = strategy.get_type_name_for_codegen(view_info.class_name);

            if (type_name.startsWith('___intr_')) {
               internal_dependencies.add(type_name);
            }

            if (!NATIVE_PRIMITIVE_TYPE_DETAILS.has(type_name)) {
               element_ctor_string = `new ${type_name}()`;
            }
         }
      }


      if (is_fixed) {
         constructor_body = `super(${fixed_count});`;

         if (
            NATIVE_PRIMITIVE_TYPE_DETAILS.has(element_type_str)
            || is_enum
            || element_type_str === 'str'
         ) {
            constructor_body += `\
      this.fill(${element_ctor_string});\
`;
         } else {
            if (element_ctor_string !== 'undefined') {
               constructor_body += `\
      for(let i = 0; i < ${fixed_count}; i++) {
         this[i] = ${element_ctor_string};
      }\
`;
            } else {
               constructor_body += `\
      this.fill(undefined);\
`;
            }
         }
      }

      const clear_method = is_fixed
         ? `\
   clear(): void {
      throw new Error('method not implemented');
   }\
`
         : `\
   clear(): void {
      for (const item of this) {
         if (
            item
            && typeof item.free === 'function'
         ) {
            item.free();
         }
      }

      this.length = 0;
   }\
`;

      const emplace_method = is_fixed
         ? ''
         : `\
   emplace(index, value) {
      const target_index = index 
         ?? this.length;
       
      if (this[target_index] == null) {
         this[target_index] = ${element_ctor_string};
      }
       
      const item = this[target_index];
       
      if (value != null) {
         if (typeof item?.z_$copy_from === 'function') {
            item.z_$copy_from(value);
         } else {
            this[target_index] = value;

            return this[target_index];
         }
      }
       
      return item;
   }
`;

      const code = `\
export class ${class_name} extends Array {
   static readonly z_$schema: SchemaLayout = ${schema_code};

   constructor() {
      ${constructor_body}
   }

   ${clear_method}

   ${emplace_method}
   
   ${has_method}
   ${delete_method}

   free(): void {
      for (const item of this) {
         if (
            item
            && typeof item.free === 'function'
         ) {
            item.free();
         }
      }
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
            if (!a?.z_$equals?.(b)) {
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