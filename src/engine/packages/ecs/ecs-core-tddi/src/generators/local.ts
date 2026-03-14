'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core-tddi/src/generators/local.ts
 */

import type * as swc from '@swc/core/index';

import type { ImportInfo, TDDIMetadata } from '@eldritch-engine/type-utils/tddi/index';
import type { IInjectionGenerator, IInjectionGeneratorRegistry } from '@eldritch-engine/type-utils/tddi/generator';

export interface LocalMetadata extends TDDIMetadata {
   /** */
   injection_type: 'ecs:inject:local';
   /** */
   target_type_name: string;
   /** */
   is_guerrero: boolean;
}

export class LocalGenerator implements IInjectionGenerator {
   readonly marker_name = 'Local';

   get_required_parameters(): string[] {
      return ['world'];
   }

   generate_metadata(
      type_node: swc.TsTypeReference,
      param_index: number,
      import_map: Map<string, ImportInfo>,
      registry: IInjectionGeneratorRegistry,
      context_file_path: string
   ): LocalMetadata | undefined {
      if (
         !type_node.typeParams
         || type_node.typeParams.params.length !== 1
      ) {
         return;
      }

      const local_type_node = type_node.typeParams.params[0]!;

      if (
         local_type_node.type === 'TsTypeReference'
         && local_type_node.typeName.type === 'Identifier'
      ) {
         let local_type_name = local_type_node.typeName.value;

         const resolved = registry.resolve_type_definition(local_type_name, context_file_path);

         if (
            resolved?.type === 'TsTypeReference'
            && resolved.typeName.type === 'Identifier'
         ) {
            local_type_name = resolved.typeName.value;
         }

         let is_guerrero = false;

         if (registry.build_registry) {
            let canonical_name = local_type_name;
            let file_path: string | undefined;

            const import_info = import_map.get(local_type_name);

            if (import_info) {
               canonical_name = import_info.named_imports
                  .find((i) => i.local_name === local_type_name)?.original_name ?? local_type_name;

               file_path = import_info.resolved_source_path
                  ?? undefined;
            }

            const meta = registry.build_registry.get_class_metadata(canonical_name, file_path, context_file_path);
            const layout = registry.build_registry.get_schema_layout(canonical_name, file_path, context_file_path);

            if (
               meta?.is_reflectable
               && layout
            ) {
               is_guerrero = true;
            }
         }

         return {
            injection_type: 'ecs:inject:local',
            marker_type_name: this.marker_name,
            target_type_name: local_type_name,
            is_guerrero
         };
      }

      return;
   }

   generate_expression(metadata: LocalMetadata): string {
      return `this.z_$${metadata.target_type_name}`;
   }

   get_required_imports(metadata: LocalMetadata): Set<string> {
      return new Set([metadata.target_type_name]);
   }

   generate_property_init_code(metadata: LocalMetadata, property_name: string): string {
      if (metadata.is_guerrero) {
         return `\
      {
         const allocator = world.storage_backend.get_allocator
            ? world.storage_backend.get_allocator()
            : undefined;

         if (allocator && ${metadata.target_type_name}.z_$schema) {
            const size = ${metadata.target_type_name}.z_$schema.total_size;
            const ptr = allocator.allocate(size, ${metadata.target_type_name});
            
            if (ptr !== 0) {
               this.${property_name} = new ${metadata.target_type_name}(
                  allocator.buffer,
                  ptr,
                  allocator,
                  //
                  undefined,
                  undefined,
                  //
                  true
               );
            }
         } else {
            console.warn(\`'${metadata.target_type_name}' cannot use allocator in local generator. if this was intentional, ignore this warning; otherwise, figure out why this occurred\`);

            this.${property_name} = new ${metadata.target_type_name}();
         }
      }\
`;
      }

      return `this.${property_name} = new ${metadata.target_type_name}();`;
   }

   generate_property_free_code(metadata: LocalMetadata, property_name: string): string {
      if (metadata.is_guerrero) {
         return `\
      if (
         this.${property_name}
         && typeof this.${property_name}.free === 'function'
      ) {
         this.${property_name}.free();

         const alloc = this.${property_name}.z_$allocator;
         const ptr = this.${property_name}.z_$byte_offset;

         if (
            alloc
            && ptr !== 0 // NULLPTR
         ) {
            alloc.free(ptr);
         }
      }\
`;
      }

      return '';
   }
}