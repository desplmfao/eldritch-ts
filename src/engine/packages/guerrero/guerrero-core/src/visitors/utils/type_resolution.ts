'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/visitors/utils/type_resolution.ts
 */

import type * as swc from '@swc/core/index';

import { type_node_to_string } from '@self/visitors/utils/ast_helpers';
import { TypeParser } from '@self/layout/parser';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import type { ReflectMetadataVisitor } from '@self/visitors/reflect_metadata_visitor';

export function is_guerrero_marker_type(
   visitor: ReflectMetadataVisitor,
   //
   type_string: string
): boolean {
   const root_type = type_string.split('<')[0]!.trim();
   const import_info = visitor.import_map.get(root_type);

   if (!import_info) {
      return false;
   }

   return visitor.registry.is_tddi_marker(root_type, import_info, 'z_$guerrero');
}

export function parse_type_string(
   type_str: string
): TypeNode {
   try {
      return new TypeParser(type_str).parse();
   } catch {
      return {
         kind: 'unknown',
         raw: type_str
      };
   }
}

export function unwrap_guerrero_type(
   node: swc.TsType
): {
   node: swc.TsType;
   unwrapped: boolean;
} {
   if (
      node.type === 'TsTypeReference'
      && node.typeName.type === 'Identifier'
      && ['t', 'OmitGuerreroBrand'].includes(node.typeName.value)
      && node.typeParams
      && node.typeParams.params.length === 1
   ) {
      return {
         node: node.typeParams.params[0]!,
         unwrapped: true
      };
   }

   return {
      node,
      unwrapped: false
   };
}

export function get_private_name(
   node: swc.PrivateName
): string {
   if (node) {
      // @ts-expect-error
      return `#${node.id?.value ?? node.value}`;
   }

   return '';
}

export function type_node_to_string_unwrapped(
   visitor: ReflectMetadataVisitor,
   //
   raw_type: swc.TsType
): {
   type_string: string;
   final_node: swc.TsType;
   unwrapped: boolean;
} {
   const { node: final_node, unwrapped } = unwrap_guerrero_type(raw_type);
   const type_string = type_node_to_string(visitor.source_code, visitor.file_span_start, final_node);

   return {
      type_string,
      final_node,
      unwrapped
   };
}