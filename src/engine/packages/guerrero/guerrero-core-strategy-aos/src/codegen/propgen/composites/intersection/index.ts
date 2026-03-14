'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/codegen/propgen/composites/intersection/index.ts
 */

import type { PropertyLayout, SchemaLayout, BinaryTypeInfo, MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode, IntersectionTypeNode } from '@eldritch-engine/type-utils/guerrero/parser';
import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { stringify_type_node } from '@eldritch-engine/guerrero-core/layout/parser';

export class IntersectionPropgen implements IPropertyCodegen {
   can_handle_type_node(
      strategy: ICodegenStrategy,
      node: TypeNode
   ): boolean {
      if (node.kind !== 'intersection') {
         return false;
      }

      const { layout_node, logical_node } = this.z_$analyze_intersection(strategy, node);

      return !!layout_node
         && !!logical_node;
   }

   calculate_binary_info(
      strategy: ICodegenStrategy,
      resolver: ITypeResolver,
      node: TypeNode,
      prop_metadata?: MetadataProperty,
      context_file_path?: string
   ): BinaryTypeInfo {
      if (node.kind !== 'intersection') {
         throw new Error(`${IntersectionPropgen.name} expects intersection`);
      }

      const { layout_node } = this.z_$analyze_intersection(strategy, node);

      if (!layout_node) {
         throw new Error('could not identify layout node in intersection');
      }

      const resolved = resolver.resolve(
         stringify_type_node(layout_node),
         false,
         prop_metadata,
         context_file_path
      );

      return resolved.binary_type_info;
   }

   can_handle(
      strategy: ICodegenStrategy,
      property_layout: PropertyLayout
   ): boolean {
      return false;
   }

   generate_getter(): string {
      throw new Error(`${IntersectionPropgen.name} does not generate property getters directly`);
   }

   generate_setter(): string {
      throw new Error(`${IntersectionPropgen.name} does not generate property setters directly`);
   }

   get_required_imports(
      strategy: ICodegenStrategy,
      property_layout: PropertyLayout
   ): Set<string> {
      return new Set();
   }

   can_handle_as_standalone(
      type_node: TypeNode
   ): boolean {
      return type_node.kind === 'intersection';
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
      if (type_node.kind !== 'intersection') {
         throw new Error(`${IntersectionPropgen.name} expects intersection`);
      }

      const { layout_node, logical_node } = this.z_$analyze_intersection(strategy, type_node);

      if (
         !layout_node
         || !logical_node
         || logical_node.kind !== 'identifier'
      ) {
         throw new Error(`invalid intersection for standalone view: ${stringify_type_node(type_node)}`);
      }

      const layout_type_str = stringify_type_node(layout_node);

      const layout_view_info = strategy.get_or_generate_view_and_schema_for_type(layout_type_str);
      const layout_view_name = strategy.get_type_name_for_codegen(layout_view_info.class_name);

      const internal_dependencies = new Set<string>();
      const imports = new Set<string>([
         'Pointer',
         'IAllocator',
         'IView',
         'IViewConstructor'
      ]);

      if (layout_view_info.class_name.startsWith('___intr_View_')) {
         internal_dependencies.add(layout_view_info.class_name);
      } else {
         imports.add(layout_view_name);
      }

      const logical_import_name = logical_node.name;
      const logical_codegen_name = strategy.get_type_name_for_codegen(logical_import_name);
      imports.add(logical_import_name);

      const schema: SchemaLayout = {
         ...layout_view_info.schema,
         class_name: class_name
      };

      const code = `\
export class ${class_name} extends ${layout_view_name} {
   constructor(
      buffer: ArrayBufferLike,
      byte_offset: Pointer,
      allocator?: IAllocator,
      //
      owner_constructor?: IViewConstructor<IView>,
      owner_allocation_ptr?: Pointer,
      //
      is_new_instance?: boolean,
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
         is_new_instance ?? false,
         //
         ...args
      );

      ${class_name}.z_$mixin();
   }

   static z_$mixed = false;

   static z_$mixin() {
      if (${class_name}.z_$mixed) {
         return;
      }

      ${class_name}.z_$mixed = true;

      const source_proto = ${logical_codegen_name}.prototype;
      const dest_proto = ${class_name}.prototype;

      const names = Object.getOwnPropertyNames(source_proto);

      for (let i = 0; i < names.length; i++) {
         const name = names[i];

         if (name !== 'constructor') {
            const desc = Object.getOwnPropertyDescriptor(source_proto, name);

            if (desc) {
               Object.defineProperty(dest_proto, name, desc);
            }
         }
      }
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

   z_$analyze_intersection(
      strategy: ICodegenStrategy,
      node: IntersectionTypeNode
   ): {
      layout_node?: TypeNode,
      logical_node?: TypeNode;
   } {
      let layout_node: TypeNode | undefined;
      let logical_node: TypeNode | undefined;

      const parts = node.types.filter(t => {
         if (t.kind === 'object') {
            return !t.properties
               .some((p) => p.key === 'z_$guerrero' && p.value === true);
         }

         return true;
      });

      for (const t of parts) {
         const can_be_layout = strategy.propgens
            .some((p) => p !== this
               && p.can_handle_as_standalone?.(t)
            );

         if (can_be_layout) {
            layout_node = t;
         } else if (t.kind === 'identifier') {
            logical_node = t;
         }
      }

      return {
         layout_node,
         logical_node
      };
   }
}