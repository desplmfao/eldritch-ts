'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/builder/visitors/optimizations/index_accessor/inference/markers.ts
 */

import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import { TypeParser } from '@self/layout/parser';
import type { RewriterContext } from '@self/builder/visitors/optimizations/index_accessor/types';

export function is_marker_import(
   ctx: RewriterContext,
   //
   name: string,
   source_path?: string
): boolean {
   const path_to_check = source_path ?? ctx.file_path;
   const import_map = ctx.registry.import_maps.get(path_to_check);

   if (!import_map) {
      return false;
   }

   const info = import_map.get(name);

   if (!info) {
      return false;
   }

   const src = info.source_path;

   return src.includes('guerrero/markers')
      || src.includes('guerrero/interfaces')
      || (info.resolved_source_path?.includes('guerrero/markers') ?? false)
      || (info.resolved_source_path?.includes('guerrero/interfaces') ?? false);
}

export function check_node_for_marker(
   ctx: RewriterContext,
   //
   node: TypeNode,
   source_path?: string
): boolean {
   if (!node) {
      return false;
   }

   switch (node.kind) {
      case 'array': {
         return check_node_for_marker(ctx, node.element_type, source_path);
      }

      case 'tuple': {
         return node.element_types
            .some((t) => check_node_for_marker(ctx, t, source_path));
      }

      case 'union': {
         return node.variants
            .some((v) => check_node_for_marker(ctx, v, source_path));
      }

      case 'intersection': {
         return node.types
            .some((t) => check_node_for_marker(ctx, t, source_path));
      }

      case 'generic': {
         if (is_marker_import(ctx, node.name, source_path)) {
            return true;
         }

         return node.type_arguments
            .some((t) => check_node_for_marker(ctx, t, source_path));
      }

      case 'identifier': {
         return is_marker_import(ctx, node.name, source_path);
      }

      default: {
         return false;
      }
   }
}

export function contains_guerrero_marker(
   ctx: RewriterContext,
   type_string: string,
   source_path?: string
): boolean {
   if (!type_string) {
      return false;
   }

   let node: TypeNode;

   try {
      node = new TypeParser(type_string).parse();
   } catch {
      return false;
   }

   return check_node_for_marker(ctx, node, source_path);
}