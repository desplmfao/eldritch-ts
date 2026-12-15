import type * as swc from '@swc/core/index';

import type { ImportInfo, TDDIMetadata } from '@eldritch-engine/type-utils/tddi/index';
import type { IInjectionGenerator, IInjectionGeneratorRegistry } from '@eldritch-engine/type-utils/tddi/generator';

export interface EventReaderMetadata extends TDDIMetadata {
   /** */
   injection_type: 'ecs:inject:event_reader';
   /** */
   event_ctor: string;
}

export class EventReaderGenerator implements IInjectionGenerator {
   readonly marker_name = 'EventReader';

   get_required_parameters(): string[] {
      return ['world'];
   }

   generate_metadata(
      type_node: swc.TsTypeReference,
      param_index: number,
      import_map: Map<string, ImportInfo>,
      registry: IInjectionGeneratorRegistry,
      context_file_path: string
   ): EventReaderMetadata | undefined {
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
            injection_type: 'ecs:inject:event_reader',
            marker_type_name: this.marker_name,
            event_ctor,
         };
      }

      return;
   }

   generate_expression(metadata: EventReaderMetadata): string {
      return `world.storage_backend.event_get_reader(${metadata.event_ctor})`;
   }

   get_required_imports(metadata: EventReaderMetadata): Set<string> {
      return new Set([
         metadata.event_ctor
      ]);
   }
}