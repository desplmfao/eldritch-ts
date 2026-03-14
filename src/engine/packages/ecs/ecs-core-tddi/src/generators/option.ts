'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core-tddi/src/generators/option.ts
 */

import type * as swc from '@swc/core/index';

import type { ImportInfo, TDDIMetadata } from '@eldritch-engine/type-utils/tddi/index';
import type { IInjectionGenerator, IInjectionGeneratorRegistry } from '@eldritch-engine/type-utils/tddi/generator';

export interface OptionMetadata extends TDDIMetadata {
   /** */
   injection_type: 'ecs:inject:option';
   /** */
   inner: TDDIMetadata;
}

export class OptionGenerator implements IInjectionGenerator {
   readonly marker_name = 'Option';

   get_required_parameters(): string[] {
      return ['world'];
   }

   generate_metadata(
      type_node: swc.TsTypeReference,
      param_index: number,
      import_map: Map<string, ImportInfo>,
      registry: IInjectionGeneratorRegistry,
      context_file_path: string
   ): OptionMetadata | undefined {
      if (
         !type_node.typeParams
         || type_node.typeParams.params.length !== 1
      ) {
         return;
      }

      const inner_node = type_node.typeParams.params[0]!;

      if (
         inner_node.type === 'TsTypeReference'
         && inner_node.typeName.type === 'Identifier'
      ) {
         const marker = inner_node.typeName.value;
         const gen = registry.get(marker);

         if (gen) {
            const inner_meta = gen.generate_metadata(inner_node, param_index, import_map, registry, context_file_path);

            if (inner_meta) {
               return {
                  injection_type: 'ecs:inject:option',
                  marker_type_name: this.marker_name,
                  inner: inner_meta
               };
            }
         }
      }

      return;
   }

   generate_expression(
      metadata: OptionMetadata,
      registry: IInjectionGeneratorRegistry
   ): string {
      const gen = registry.get(metadata.inner.marker_type_name);

      if (
         !gen
         || !gen.generate_expression
      ) {
         return 'undefined';
      }

      const expr = gen.generate_expression(metadata.inner, registry);

      // i hate this
      return `(() => { try { return ${expr}; } catch(e) { return; } })()`;
   }

   get_required_imports(
      metadata: OptionMetadata,
      registry: IInjectionGeneratorRegistry
   ): Set<string> {
      const gen = registry.get(metadata.inner.marker_type_name);

      return gen
         ? gen.get_required_imports(metadata.inner, registry)
         : new Set();
   }
}