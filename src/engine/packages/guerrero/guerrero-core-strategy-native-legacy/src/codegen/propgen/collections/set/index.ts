'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/src/codegen/propgen/collections/set/index.ts
 */

import type { PropertyLayout, BinaryTypeInfo, MetadataProperty, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode, GenericTypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { TypeParser, stringify_type_node } from '@eldritch-engine/guerrero-core/layout/parser';
import { get_effective_property_type } from '@eldritch-engine/guerrero-core/codegen/utils';
import { generate_schema_layout_code } from '@eldritch-engine/guerrero-core/utils/schema';

import { NATIVE_PRIMITIVE_TYPES } from '@self/metadata';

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
      if (node.kind !== 'generic') {
         throw new Error(`DynamicSetPropgen: expected generic node, got ${node.kind}`);
      }

      const element_type_node = node.type_arguments[0];
      const element_type_str = element_type_node
         ? stringify_type_node(element_type_node)
         : 'any';

      const element_view_result = strategy.get_or_generate_view_and_schema_for_type(element_type_str, context_file_path);

      return {
         size: POINTER_SIZE,
         alignment: POINTER_SIZE,
         is_dynamic: true,
         has_dynamic_data: true,
         is_ptr: true,
         element_type: element_type_str,
         element_schema: element_view_result?.schema
      };
   }

   can_handle(
      strategy: ICodegenStrategy,
      //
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
      //
      property_layout: PropertyLayout
   ): Set<string> {
      const imports = new Set([
         'hash_djb2',
         'deep_hash'
      ]);

      if (this.z_$is_deep(strategy, property_layout)) {
         const type_to_check = get_effective_property_type(property_layout);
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

      let type_annotation = 'Set<any>';

      if (this.z_$is_deep(strategy, property_layout)) {
         const type_to_check = get_effective_property_type(property_layout);
         const type_info = strategy.get_or_generate_view_and_schema_for_type(type_to_check, undefined, { use_deep_equality: true });

         type_annotation = strategy.get_type_name_for_codegen(type_info.class_name);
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

      let return_type = 'Set<any>';

      if (this.z_$is_deep(strategy, property_layout)) {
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

      if (this.z_$is_deep(strategy, property_layout)) {
         const type_to_check = get_effective_property_type(property_layout);
         const type_info = strategy.get_or_generate_view_and_schema_for_type(type_to_check, undefined, { use_deep_equality: true });
         const deep_class_name = strategy.get_type_name_for_codegen(type_info.class_name);

         assignment_logic = `
      if (value instanceof ${deep_class_name}) {
         this.z_$${prop_key_str} = value;
      } else {
         const deep_wrapper = new ${deep_class_name}();

         for (const v of value) {
            deep_wrapper.add(v);
         }

         this.z_$${prop_key_str} = deep_wrapper;
      }
`;
      }

      return `\
   ${setter_access} ${prop_key_str}(value: Set<any>) {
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

      if (this.z_$is_deep(strategy, property_layout)) {
         if (is_optional) {
            hash_call = `(this.${prop_key_str}?.z_$hash?.() ?? 0)`;
         } else {
            hash_call = `this.${prop_key_str}.z_$hash()`;
         }
      } else {
         if (is_optional) {
            hash_call = `(this.${prop_key_str} ? deep_hash(this.${prop_key_str}) : 0)`;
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

      if (this.z_$is_deep(strategy, property_layout)) {
         return `\
      if (
         this.${prop_key_str} !== other.${prop_key_str}
         && !this.${prop_key_str}?.z_$equals?.(other.${prop_key_str})
         && !deep_equal(this.${prop_key_str}, other.${prop_key_str})
      ) {
         return false;
      }\
`;
      }

      return `\
      if (
         this.${prop_key_str} !== other.${prop_key_str}
         && !this.${prop_key_str}?.z_$equals?.(other.${prop_key_str})
      ) {
         return false;
      }\
`;
   }

   can_handle_as_standalone(
      type_node: TypeNode
   ): boolean {
      return type_node.kind === 'generic'
         && type_node.name === 'set';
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
      const generic_node = type_node as GenericTypeNode;
      const element_type_node = generic_node.type_arguments[0];
      const element_type_str = element_type_node ? stringify_type_node(element_type_node) : 'any';

      const imports = new Set<string>([
         'SchemaLayout',
         'POINTER_SIZE',
         'hash_djb2',
         'deep_hash',
         'deep_equal'
      ]);

      const internal_dependencies = new Set<string>();

      const element_view_result = strategy.get_or_generate_view_and_schema_for_type(element_type_str);

      if (element_view_result.class_name.startsWith('___intr_View_')) {
         internal_dependencies.add(element_view_result.class_name);
      }

      if (element_type_node?.kind === 'identifier') {
         imports.add(element_type_node.name);
      }

      const schema_layout: SchemaLayout = {
         class_name: class_name,
         total_size: POINTER_SIZE,
         alignment: POINTER_SIZE,
         has_dynamic_data: true,
         properties: []
      };

      const schema_code = generate_schema_layout_code(strategy, schema_layout);

      if (options?.use_deep_equality) {
         const base_view = strategy.get_or_generate_view_and_schema_for_type(stringify_type_node(type_node), undefined, { use_deep_equality: false });
         const base_class_name = strategy.get_type_name_for_codegen(base_view.class_name);

         if (base_view.class_name.startsWith('___intr_')) {
            internal_dependencies.add(base_view.class_name);
         } else {
            imports.add(base_class_name);
         }

         let element_hash_logic = '';

         if (NATIVE_PRIMITIVE_TYPES.has(element_type_str)) {
            element_hash_logic = 'item | 0';
         } else if (element_type_str === 'str') {
            element_hash_logic = 'hash_djb2(item)';
         } else {
            element_hash_logic = '(item?.z_$hash?.() ?? deep_hash(item))';
         }

         const code = `\
export class ${class_name} extends ${base_class_name} {
   static readonly z_$schema: SchemaLayout = ${schema_code};
   
   add(value: any): this {
      if (!this.has(value)) {
         super.add(value);
      }

      return this;
   }

   has(value: any): boolean {
      for (const existing_value of this) {
         if (
            existing_value === value
            || (existing_value?.z_$equals?.(value))
            || deep_equal(existing_value, value)
         ) {
            return true;
         }
      }

      return false;
   }

   delete(value: any): boolean {
      for (const existing_value of this) {
         if (
            existing_value === value
            || (existing_value?.z_$equals?.(value))
            || deep_equal(existing_value, value)
         ) {
            return super.delete(existing_value);
         }
      }

      return false;
   }

   z_$hash(): number {
      let hash = 17;

      for (const item of this.values()) {
         hash = (hash ^ ${element_hash_logic}) | 0;
      }

      return hash;
   }

   z_$equals(other: any): boolean {
      if (
         !(other instanceof Set)
         || this.size !== other.size
      ) {
         return false;
      }

      for (const item of this.values()) {
         if (!other.has(item)) {
            return false;
         }
      }

      return true;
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

      const code = `\
export class ${class_name} extends Set {
   static readonly z_$schema: SchemaLayout = ${schema_code};

   z_$hash(): number {
      return 0; 
   }

   z_$equals(other: any): boolean {
      if (this === other) {
         return true;
      }

      if (!(other instanceof Set)) {
         return false;
      }

      if (this.size !== other.size) {
         return false;
      }

      for (const item of this) {
         if (!other.has(item)) {
            return false;
         }
      }

      return true;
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

   z_$is_deep(strategy: ICodegenStrategy, layout: PropertyLayout): boolean {
      if (layout.use_deep_equality != null) {
         return layout.use_deep_equality;
      }

      const el_type = layout.binary_info.element_type;

      if (!el_type) {
         return false;
      }

      if (
         el_type === 'str'
         || el_type === 'string'
      ) {
         return false;
      }

      if (NATIVE_PRIMITIVE_TYPES.has(el_type)) {
         return false;
      }

      strategy.get_or_generate_view_and_schema_for_type(el_type, strategy.current_file_path);

      const meta = strategy.registry.get_class_metadata(el_type, undefined, strategy.current_file_path);

      if (meta?.definition_type === 'enum') {
         return false;
      }

      return true;
   }
}