'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core-tddi/src/generators/or.ts
 */

import type * as swc from '@swc/core/index';

import type { ImportInfo, TDDIMetadata } from '@eldritch-engine/type-utils/tddi/index';
import type { IInjectionGenerator, IInjectionGeneratorRegistry } from '@eldritch-engine/type-utils/tddi/generator';

export interface OrMetadata extends TDDIMetadata {
   /** */
   injection_type: 'ecs:inject:or';
   /** */
   left: TDDIMetadata;
   /** */
   right: TDDIMetadata;
}

export class OrGenerator implements IInjectionGenerator {
   readonly marker_name = 'Or';

   get_required_parameters(): string[] {
      return ['world'];
   }

   generate_metadata(
      type_node: swc.TsTypeReference,
      param_index: number,
      import_map: Map<string, ImportInfo>,
      registry: IInjectionGeneratorRegistry,
      context_file_path: string
   ): OrMetadata | undefined {
      if (
         !type_node.typeParams
         || type_node.typeParams.params.length !== 2
      ) {
         return;
      }

      const process = (node: swc.TsType) => {
         if (
            node.type === 'TsTypeReference'
            && node.typeName.type === 'Identifier'
         ) {
            const gen = registry.get(node.typeName.value);

            return gen?.generate_metadata(node, param_index, import_map, registry, context_file_path);
         }

         return;
      };

      const left = process(type_node.typeParams.params[0]!);
      const right = process(type_node.typeParams.params[1]!);

      return (
         left
         && right
      )
         ? {
            injection_type: 'ecs:inject:or',
            marker_type_name: this.marker_name,
            left, right
         }
         : undefined;
   }

   generate_expression(
      metadata: OrMetadata,
      registry: IInjectionGeneratorRegistry
   ): string {
      const left_gen = registry.get(metadata.left.marker_type_name);
      const right_gen = registry.get(metadata.right.marker_type_name);

      const l_expr = left_gen?.generate_expression?.(metadata.left, registry);
      const r_expr = right_gen?.generate_expression?.(metadata.right, registry);

      return `(() => { try { return ${l_expr}; } catch(e) { return ${r_expr}; } })()`;
   }

   get_required_imports(
      metadata: OrMetadata,
      registry: IInjectionGeneratorRegistry
   ): Set<string> {
      const imports = new Set<string>();

      const l_gen = registry.get(metadata.left.marker_type_name);
      const r_gen = registry.get(metadata.right.marker_type_name);

      if (l_gen) {
         for (const i of l_gen.get_required_imports(metadata.left, registry)) {
            imports.add(i);
         }
      }

      if (r_gen) {
         for (const i of r_gen.get_required_imports(metadata.right, registry)) {
            imports.add(i);
         }
      }

      return imports;
   }
}