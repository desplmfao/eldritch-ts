'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/src/codegen/propgen/collections/map/index.ts
 */

import type { PropertyLayout, BinaryTypeInfo, MetadataProperty, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { TypeParser, stringify_type_node } from '@eldritch-engine/guerrero-core/layout/parser';
import { get_effective_property_type } from '@eldritch-engine/guerrero-core/codegen/utils';
import { generate_schema_layout_code } from '@eldritch-engine/guerrero-core/utils/schema';

import { NATIVE_PRIMITIVE_TYPES, NATIVE_PRIMITIVE_TYPE_DETAILS } from '@self/metadata';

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
            throw new Error('map requires 2 arguments');
         }

         key_type = stringify_type_node(node.type_arguments[0]!);
         value_type = stringify_type_node(node.type_arguments[1]!);
      } else {
         throw new Error('invalid node kind');
      }

      let key_schema: SchemaLayout | undefined;
      let value_schema: SchemaLayout | undefined;

      if (
         key_type !== 'str'
         && !NATIVE_PRIMITIVE_TYPES.has(key_type)
      ) {
         key_schema = strategy.get_or_generate_view_and_schema_for_type(key_type, context_file_path).schema;
      }

      if (
         value_type !== 'str'
         && !NATIVE_PRIMITIVE_TYPES.has(value_type)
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
      property_layout: PropertyLayout
   ): boolean {
      if (property_layout.binary_info.key_type != null) {
         return true;
      }

      const type_to_check = get_effective_property_type(property_layout);
      const type_to_check_parsed = new TypeParser(type_to_check).parse();

      return (property_layout.binary_info.is_dynamic ?? false)
         && this.can_handle_type_node(strategy, type_to_check_parsed);
   }

   get_required_imports(
      strategy: ICodegenStrategy,
      property_layout: PropertyLayout
   ): Set<string> {
      const type_to_check = get_effective_property_type(property_layout);
      const node = new TypeParser(type_to_check).parse();

      const imports = new Set<string>([
         'hash_djb2',
         'deep_hash'
      ]);

      let key_node: TypeNode | undefined;
      let val_node: TypeNode | undefined;

      if (node.kind === 'generic') {
         key_node = node.type_arguments[0];
         val_node = node.type_arguments[1];
      }

      if (
         key_node
         && key_node.kind === 'identifier'
      ) {
         imports.add(key_node.name);
      }

      if (
         val_node
         && val_node.kind === 'identifier'
      ) {
         imports.add(val_node.name);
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
      let type_annotation = 'Map';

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
      let return_type = 'Map';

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
      //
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

         for (const [k, v] of value) {
            deep_wrapper.set(k, v);
         }

         this.z_$${prop_key_str} = deep_wrapper;
      }
`;
      }

      return `\
   ${setter_access} ${prop_key_str}(value: Map<any, any>) {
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
         hash_call = `(this.${prop_key_str}?.z_$hash?.() ?? 0)`;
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
      //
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

   can_handle_as_standalone(type_node: TypeNode): boolean {
      return type_node.kind === 'generic'
         && type_node.name === 'map';
   }

   generate_standalone_view_class(
      strategy: ICodegenStrategy,
      //
      type_node: TypeNode,
      class_name: string,
      options?: { use_deep_equality?: boolean; }
   ) {
      let key_type_str: string;
      let value_type_str: string;

      let key_type_node!: TypeNode;
      let value_type_node!: TypeNode;

      if (type_node.kind === 'generic') {
         key_type_node = type_node.type_arguments[0]!;
         value_type_node = type_node.type_arguments[1]!;
      }

      key_type_str = stringify_type_node(key_type_node);
      value_type_str = stringify_type_node(value_type_node);

      const imports = new Set<string>([
         'SchemaLayout',
         'POINTER_SIZE',
         'hash_djb2',
         'deep_hash',
         'deep_equal'
      ]);

      const internal_dependencies = new Set<string>();

      if (key_type_node.kind === 'identifier') {
         imports.add(key_type_node.name);

         const view_info = strategy.get_or_generate_view_and_schema_for_type(key_type_str);

         if (view_info.class_name.startsWith('___intr_')) {
            internal_dependencies.add(view_info.class_name);
         }
      }

      if (value_type_node.kind === 'identifier') {
         imports.add(value_type_node.name);

         const view_info = strategy.get_or_generate_view_and_schema_for_type(value_type_str);

         if (view_info.class_name.startsWith('___intr_')) {
            internal_dependencies.add(view_info.class_name);
         }
      }

      const schema: SchemaLayout = {
         class_name: class_name,
         total_size: POINTER_SIZE,
         alignment: POINTER_SIZE,
         has_dynamic_data: true,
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

         let key_hash_logic = '';

         if (NATIVE_PRIMITIVE_TYPES.has(key_type_str)) {
            key_hash_logic = 'k | 0';
         } else if (key_type_str === 'str') {
            key_hash_logic = 'hash_djb2(k)';
         } else {
            key_hash_logic = '(k?.z_$hash?.() ?? deep_hash(k))';
         }

         let val_hash_logic = '';

         if (NATIVE_PRIMITIVE_TYPES.has(value_type_str)) {
            val_hash_logic = 'v | 0';
         } else if (value_type_str === 'str') {
            val_hash_logic = 'hash_djb2(v)';
         } else {
            val_hash_logic = '(v?.z_$hash?.() ?? deep_hash(v))';
         }

         const code = `\
export class ${class_name} extends ${base_class_name} {
   static readonly z_$schema: SchemaLayout = ${schema_code};

   z_$hash(): number {
      let hash = 17;

      for (const [k, v] of this) {
         const entry_hash = (${key_hash_logic} ^ ${val_hash_logic}) | 0;

         hash = (hash ^ entry_hash) | 0;
      }

      return hash;
   }

   z_$equals(other: any): boolean {
      if (
         !(other instanceof Map)
         || this.size !== other.size
      ) {
         return false;
      }

      for (const [k, v] of this) {
         if (!other.has(k)) {
            return false;
         }

         const ov = other.get(k);

         if (v?.z_$equals) {
            if (!v.z_$equals(ov)) {
               return false;
            }
         } else if (v !== ov) {
            if (!deep_equal(v, ov)) {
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

      let default_val_expr = 'undefined';

      if (NATIVE_PRIMITIVE_TYPE_DETAILS.has(value_type_str)) {
         const d = NATIVE_PRIMITIVE_TYPE_DETAILS.get(value_type_str)!;

         if (d.ts_type === 'boolean') {
            default_val_expr = 'false';
         } else if (d.ts_type === 'bigint') {
            default_val_expr = '0n';
         } else {
            default_val_expr = '0';
         }
      } else if (value_type_str === 'str') {
         default_val_expr = "''";
      } else {
         const info = strategy.get_or_generate_view_and_schema_for_type(value_type_str);
         const type_name = strategy.get_type_name_for_codegen(info.class_name);

         default_val_expr = `new ${type_name}()`;
      }

      const code = `\
export class ${class_name} extends Map {
   static readonly z_$schema: SchemaLayout = ${schema_code};

   emplace(key) {
      let value = this.get(key);

      if (value == null) {
         value = ${default_val_expr};

         this.set(key, value);
      }

      return value;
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
}