'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core-tddi/src/generators/event_writer.ts
 */

import type * as swc from '@swc/core/index';

import type { ImportInfo, TDDIMetadata } from '@eldritch-engine/type-utils/tddi/index';
import type { IInjectionGenerator, IInjectionGeneratorRegistry } from '@eldritch-engine/type-utils/tddi/generator';

export interface EventWriterMetadata extends TDDIMetadata {
   /** */
   injection_type: 'ecs:inject:event_writer';
   /** */
   event_ctor: string;
}

export class EventWriterGenerator implements IInjectionGenerator {
   readonly marker_name = 'EventWriter';

   get_required_parameters(): string[] {
      return ['world'];
   }

   generate_metadata(
      type_node: swc.TsTypeReference,
      param_index: number,
      import_map: Map<string, ImportInfo>,
      registry: IInjectionGeneratorRegistry,
      context_file_path: string
   ): EventWriterMetadata | undefined {
      if (
         !type_node.typeParams
         || type_node.typeParams.params.length !== 1
      ) {
         return;
      }

      const event_type_node = type_node.typeParams.params[0]!;

      if (
         event_type_node.type === 'TsTypeReference'
         && event_type_node.typeName.type === 'Identifier'
      ) {
         let event_ctor = event_type_node.typeName.value;

         const resolved = registry.resolve_type_definition(event_ctor, context_file_path);

         if (
            resolved?.type === 'TsTypeReference'
            && resolved.typeName.type === 'Identifier'
         ) {
            event_ctor = resolved.typeName.value;
         }

         return {
            injection_type: 'ecs:inject:event_writer',
            marker_type_name: this.marker_name,
            event_ctor,
         };
      }

      return;
   }

   generate_expression(metadata: EventWriterMetadata): string {
      return `z_$tddi_get_event_writer(world, ${metadata.event_ctor})`;
   }

   get_required_imports(metadata: EventWriterMetadata): Set<string> {
      return new Set([
         metadata.event_ctor,
         //
         'z_$tddi_get_event_writer'
      ]);
   }
}