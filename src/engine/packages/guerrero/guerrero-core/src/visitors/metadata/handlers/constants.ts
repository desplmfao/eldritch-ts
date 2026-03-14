'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/visitors/metadata/handlers/constants.ts
 */

import type * as swc from '@swc/core/index';

import { get_start_including_docs, extract_jsdoc_description } from '@self/visitors/utils/ast_helpers';
import { parse_type_string, type_node_to_string_unwrapped } from '@self/visitors/utils/type_resolution';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import type { ReflectMetadataVisitor } from '@self/visitors/reflect_metadata_visitor';

export function capture_constant_docs(
   visitor: ReflectMetadataVisitor,
   //
   decl: swc.VariableDeclarator,
   //
   export_start_offset: number,
   is_exported: boolean
): void {
   if (decl.id.type !== 'Identifier') {
      return;
   }

   const name = decl.id.value;
   const start_offset = export_start_offset;
   const effective_start_offset = get_start_including_docs(visitor.source_code, start_offset);

   const description = visitor.z_$capture_docs ? extract_jsdoc_description(visitor.source_code, start_offset) : undefined;
   const start_loc = visitor.source_map.get_location(effective_start_offset);
   const end_loc = visitor.source_map.get_location(decl.span.end - visitor.file_span_start);

   let type_string: string | undefined;
   let type_node: TypeNode | undefined;

   // @ts-expect-error
   if (decl.id.typeAnnotation) {
      // @ts-expect-error
      const raw_type = decl.id.typeAnnotation.typeAnnotation;
      const { type_string: ts } = type_node_to_string_unwrapped(visitor, raw_type);

      type_string = ts;
      type_node = parse_type_string(type_string);
   }

   let value: unknown;
   let has_value = false;

   if (visitor.local_constants.has(name)) {
      value = visitor.local_constants.get(name);
      has_value = true;
   }

   visitor.collected_constants.push({
      name,
      file_path: visitor.file_path,
      start_line: start_loc.line,
      start_column: start_loc.column,
      end_line: end_loc.line,
      end_column: end_loc.column,
      start_offset: effective_start_offset,
      end_offset: decl.span.end - visitor.file_span_start,
      description,
      type: type_string,
      type_node,
      value,
      has_value,
      is_exported,
      imports: visitor.import_map
   });
}