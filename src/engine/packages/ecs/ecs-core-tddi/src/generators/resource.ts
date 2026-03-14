'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core-tddi/src/generators/resource.ts
 */

import type * as swc from '@swc/core/index';

import type { ImportInfo, TDDIMetadata } from '@eldritch-engine/type-utils/tddi/index';
import type { IInjectionGenerator, IInjectionGeneratorRegistry } from '@eldritch-engine/type-utils/tddi/generator';

export interface ResMetadata extends TDDIMetadata {
   /** */
   injection_type: 'ecs:inject:resource';
   /** */
   resource_ctor: string;
   /** */
   is_readonly: boolean;
}

export class ResourceGenerator implements IInjectionGenerator {
   readonly marker_name = 'Res';

   get_required_parameters(): string[] {
      return ['world'];
   }

   generate_metadata(
      type_node: swc.TsTypeReference,
      param_index: number,
      import_map: Map<string, ImportInfo>,
      registry: IInjectionGeneratorRegistry,
      context_file_path: string
   ): ResMetadata | undefined {
      if (
         !type_node.typeParams
         || type_node.typeParams.params.length !== 1
      ) {
         return;
      }

      let resource_type_node = type_node.typeParams.params[0]!;
      let is_readonly = false;

      if (
         resource_type_node.type === 'TsTypeReference'
         && resource_type_node.typeName.type === 'Identifier'
         && resource_type_node.typeName.value === 'Readonly'
      ) {
         is_readonly = true;

         resource_type_node = resource_type_node.typeParams!.params[0]!;
      }

      if (
         resource_type_node.type === 'TsTypeReference'
         && resource_type_node.typeName.type === 'Identifier'
      ) {
         let resource_ctor = resource_type_node.typeName.value;

         const resolved = registry.resolve_type_definition(resource_ctor, context_file_path);

         if (
            resolved?.type === 'TsTypeReference'
            && resolved.typeName.type === 'Identifier'
         ) {
            resource_ctor = resolved.typeName.value;
         }

         return {
            injection_type: 'ecs:inject:resource',
            marker_type_name: this.marker_name,
            resource_ctor,
            is_readonly,
         };
      }

      return;
   }

   generate_expression(metadata: ResMetadata): string {
      return `z_$tddi_get_res(world, ${metadata.resource_ctor}) as ${metadata.resource_ctor}`;
   }

   get_required_imports(metadata: ResMetadata): Set<string> {
      return new Set([
         metadata.resource_ctor,
         //
         'z_$tddi_get_res'
      ]);
   }
}