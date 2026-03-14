'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/codegen/propgen/composites/pick/index.ts
 */

import type { PropertyLayout, SchemaLayout, BinaryTypeInfo, MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { stringify_type_node } from '@eldritch-engine/guerrero-core/layout/parser';
import { align_offset } from '@eldritch-engine/guerrero-core/layout/calculator';

export class PickPropgen implements IPropertyCodegen {
   can_handle_type_node(
      strategy: ICodegenStrategy,
      //
      node: TypeNode
   ): boolean {
      return node.kind === 'generic'
         && node.name === 'Pick';
   }

   calculate_binary_info(
      strategy: ICodegenStrategy,
      resolver: ITypeResolver,
      //
      node: TypeNode,
      prop_metadata?: MetadataProperty,
      context_file_path?: string
   ): BinaryTypeInfo {
      const analysis = this.z_$analyze_pick(strategy, resolver, node, context_file_path);

      return {
         size: analysis.total_size,
         alignment: analysis.alignment,
         is_nested_struct: true,
         has_dynamic_data: analysis.has_dynamic_data
      };
   }

   can_handle(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): boolean {
      return false;
   }

   generate_getter(): string {
      throw new Error('Pick properties must be handled as standalone views or processed at a higher level');
   }

   generate_setter(): string {
      throw new Error('Pick properties must be handled as standalone views or processed at a higher level');
   }

   get_required_imports(): Set<string> {
      return new Set();
   }

   can_handle_as_standalone(type_node: TypeNode): boolean {
      return type_node.kind === 'generic'
         && type_node.name === 'Pick';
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
      const analysis = this.z_$analyze_pick(strategy, strategy.resolver, type_node, strategy.current_file_path);

      const schema: SchemaLayout = {
         class_name: class_name,
         total_size: analysis.total_size,
         alignment: analysis.alignment,
         has_dynamic_data: analysis.has_dynamic_data,
         properties: analysis.filtered_props
      };

      const result = strategy.generate_view_class(schema, class_name);

      for (const prop of analysis.filtered_props) {
         const type_name = strategy.get_type_name_for_codegen(prop.fqt ?? prop.type);

         if (type_name.startsWith('___intr_')) {
            result.internal_dependencies.add(type_name);
         }
      }

      return {
         code: result.code,
         imports: result.imports,
         schema: schema,
         internal_dependencies: result.internal_dependencies
      };
   }

   z_$collect_all_properties_from_metadata(
      strategy: ICodegenStrategy,
      //
      class_name: string,
      context_path: string
   ): MetadataProperty[] {
      const meta = strategy.registry.get_class_metadata(class_name, undefined, context_path);

      if (!meta) {
         return [];
      }

      const all_props: MetadataProperty[] = [];

      if (
         meta.extends_type_names
         && meta.extends_type_names.length > 0
      ) {
         const parent_name = meta.extends_type_names[0]!;
         const resolved_parent = strategy.registry.resolve_canonical_identifier(parent_name, meta.file_path);

         all_props.push(
            ...this.z_$collect_all_properties_from_metadata(
               strategy,
               resolved_parent.name,
               resolved_parent.file_path
            )
         );
      }

      for (const prop of meta.properties) {
         all_props.push(prop);
      }

      return all_props;
   }

   z_$analyze_pick(
      strategy: ICodegenStrategy,
      resolver: ITypeResolver,
      //
      node: TypeNode,
      context_file_path?: string
   ): {
      target_type_str: string;
      keys: Set<string>;
      filtered_props: PropertyLayout[];
      total_size: number;
      alignment: number;
      has_dynamic_data: boolean;
   } {
      if (
         node.kind !== 'generic'
         || node.name !== 'Pick'
      ) {
         throw new Error(`PickPropgen expected Pick<T, K>, got ${node.kind}`);
      }

      const target_node = node.type_arguments[0]!;
      const key_node = node.type_arguments[1]!;

      if (target_node.kind !== 'identifier') {
         throw new Error('Pick target T must be a named struct identifier');
      }

      const target_type_str = stringify_type_node(target_node);
      const keys_to_pick = new Set<string>();

      const extract_keys = (kn: TypeNode) => {
         if (kn.kind === 'string_literal') {
            keys_to_pick.add(kn.value);
         } else if (kn.kind === 'union') {
            for (const v of kn.variants) {
               extract_keys(v);
            }
         }
      };

      extract_keys(key_node);

      const source_props = this.z_$collect_all_properties_from_metadata(strategy, target_node.name, context_file_path || '');
      const filtered_props: PropertyLayout[] = [];

      let current_offset = 0;
      let max_align = 1;
      let has_dynamic_data = false;

      for (const prop_meta of source_props) {
         if (!keys_to_pick.has(String(prop_meta.property_key))) {
            continue;
         }

         const resolved = resolver.resolve(prop_meta.type, prop_meta.is_optional, prop_meta, context_file_path);
         const bti = resolved.binary_type_info;

         const align = bti.alignment;
         current_offset = align_offset(current_offset, align);

         const layout: PropertyLayout = {
            ...prop_meta,
            fqt: resolved.canonical_string,
            offset: current_offset,
            size: bti.size,
            alignment: align,
            binary_info: bti,
            is_inherited: false
         };

         current_offset += bti.size;
         max_align = Math.max(max_align, align);

         if (bti.has_dynamic_data) {
            has_dynamic_data = true;
         }

         filtered_props.push(layout);
      }

      for (let i = 0; i < filtered_props.length; i++) {
         filtered_props[i]!.order = i;
      }

      const total_size = align_offset(current_offset, max_align);

      return {
         target_type_str,
         keys: keys_to_pick,
         filtered_props,
         total_size,
         alignment: max_align,
         has_dynamic_data
      };
   }
}