'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/codegen/reactivity.ts
 */

import type { ICodegenMiddleware, ICodegenStrategy } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { PropertyLayout, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';

export class ReactivityMiddleware implements ICodegenMiddleware {
   z_$is_component_cache = new Map<string, boolean>();
   z_$is_resource_cache = new Map<string, boolean>();

   get_required_imports(
      strategy: ICodegenStrategy,
      layout: PropertyLayout,
      class_name: string
   ): Set<string> {
      return new Set();
   }

   get_required_class_imports(
      strategy: ICodegenStrategy,
      layout: SchemaLayout,
      class_name: string
   ): Set<string> {
      if (
         this.z_$is_component(strategy, class_name)
         || this.z_$is_resource(strategy, class_name)
      ) {
         return new Set([
            'ReactiveBitset'
         ]);
      }

      return new Set();
   }

   generate_class_fields(
      strategy: ICodegenStrategy,
      layout: SchemaLayout,
      class_name: string
   ): string | undefined {
      if (this.z_$is_component(strategy, class_name)) {
         return `\
   z_$mutated_bitset: ReactiveBitset;
   z_$entity_index: number = -1;\
`;
      }

      if (this.z_$is_resource(strategy, class_name)) {
         return `\
   z_$mutated_bitset: ReactiveBitset;
   z_$type_id: number = -1;\
`;
      }

      return;
   }

   generate_constructor_extensions(
      strategy: ICodegenStrategy,
      layout: SchemaLayout,
      class_name: string
   ): {
      constructor_params?: string;
      this_assignments?: string;
      injected_properties?: string;
   } | undefined {
      if (this.z_$is_component(strategy, class_name)) {
         return {
            constructor_params: '',
            this_assignments: `\
      this.z_$mutated_bitset = args[0];
      this.z_$entity_index = args[1] ?? -1;\
`
         };
      }

      if (this.z_$is_resource(strategy, class_name)) {
         return {
            constructor_params: '',
            this_assignments: `\
      this.z_$mutated_bitset = args[0];
      this.z_$type_id = args[1] ?? -1;\
`
         };
      }

      return;
   }

   generate_setter_end(
      strategy: ICodegenStrategy,
      layout: PropertyLayout,
      class_name: string
   ): string | undefined {
      if (this.z_$is_component(strategy, class_name)) {
         return `\
      if (this.z_$entity_index !== -1) {
         this.z_$mutated_bitset.set(this.z_$entity_index);
      }\
`;
      }

      if (this.z_$is_resource(strategy, class_name)) {
         return `\
      if (this.z_$type_id !== -1) {
         this.z_$mutated_bitset.set(this.z_$type_id);
      }\
`;
      }

      return;
   }

   z_$is_component(
      strategy: ICodegenStrategy,
      class_name: string
   ): boolean {
      return this.z_$check_inheritance(
         strategy,
         class_name,
         'Component',
         '/ecs-core/src/types/component.ts',
         this.z_$is_component_cache
      );
   }

   z_$is_resource(
      strategy: ICodegenStrategy,
      class_name: string
   ): boolean {
      return this.z_$check_inheritance(
         strategy,
         class_name,
         'Resource',
         '/ecs-core/src/types/resource.ts',
         this.z_$is_resource_cache
      );
   }

   z_$check_inheritance(
      strategy: ICodegenStrategy,
      class_name: string,
      target_base_name: string,
      target_base_file_suffix: string,
      cache: Map<string, boolean>
   ): boolean {
      if (!strategy.current_file_path) {
         return false;
      }

      const cache_key = `${strategy.current_file_path}::${class_name}`;

      if (cache.has(cache_key)) {
         return cache.get(cache_key)!;
      }

      const queue = [
         {
            name: class_name,
            file: strategy.current_file_path
         }
      ];

      const visited = new Set<string>();

      while (queue.length > 0) {
         const { name, file } = queue.shift()!;

         const key = `${file}::${name}`;

         if (visited.has(key)) {
            continue;
         }

         visited.add(key);

         const normalized_file = file.replace(/\\/g, '/');

         if (
            name === target_base_name
            && normalized_file.endsWith(target_base_file_suffix)
         ) {
            cache.set(cache_key, true);

            return true;
         }

         const meta = strategy.registry.get_class_metadata(name, undefined, file);

         if (
            meta
            && meta.extends_type_names
         ) {
            for (const parent_name of meta.extends_type_names) {
               const resolved = strategy.registry.resolve_canonical_identifier(parent_name, file);

               if (
                  resolved
                  && resolved.file_path
               ) {
                  queue.push({
                     name: resolved.name,
                     file: resolved.file_path
                  });
               }
            }
         }
      }

      cache.set(cache_key, false);

      return false;
   }
}