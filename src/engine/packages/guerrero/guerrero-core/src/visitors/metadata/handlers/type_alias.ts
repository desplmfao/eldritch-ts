'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/visitors/metadata/handlers/type_alias.ts
 */

import type * as swc from '@swc/core/index';

import { get_start_including_docs, extract_jsdoc_description, type_node_to_string } from '@self/visitors/utils/ast_helpers';
import { parse_type_string, type_node_to_string_unwrapped } from '@self/visitors/utils/type_resolution';

import type { ReflectMetadataVisitor } from '@self/visitors/reflect_metadata_visitor';

export function handle_type_alias_declaration(
   visitor: ReflectMetadataVisitor,
   //
   decl: swc.TsTypeAliasDeclaration
): swc.TsTypeAliasDeclaration {
   const alias_name = decl.id.value;

   const params = decl.typeParams?.parameters
      .map((p) => {
         return {
            name: p.name.value,
            default: p.default
               ? parse_type_string(type_node_to_string(visitor.source_code, visitor.file_span_start, p.default))
               : undefined
         };
      });

   let type_annotation_node = decl.typeAnnotation;
   const { type_string: target_type_string } = type_node_to_string_unwrapped(visitor, type_annotation_node);

   if (target_type_string === '') {
      return decl;
   }

   if (
      visitor.collected_aliases.has(alias_name)
      && !visitor.is_in_test_file
   ) {
      visitor.warn_fn(`duplicate definition for type alias '${alias_name}'. the last one will be used`);
   }

   visitor.collected_aliases.set(alias_name, target_type_string);

   if (visitor.z_$verbose) {
      visitor.log_fn(`found type alias: '${alias_name}' -> '${target_type_string}'`);
   }

   const start_offset = decl.span.start - visitor.file_span_start;
   const effective_start_offset = get_start_including_docs(visitor.source_code, start_offset);

   const description = visitor.z_$capture_docs ? extract_jsdoc_description(visitor.source_code, start_offset) : undefined;
   const start_loc = visitor.source_map.get_location(effective_start_offset);
   const end_loc = visitor.source_map.get_location(decl.span.end - visitor.file_span_start);

   visitor.collected_type_aliases.push({
      name: alias_name,
      file_path: visitor.file_path,
      start_line: start_loc.line,
      start_column: start_loc.column,
      end_line: end_loc.line,
      end_column: end_loc.column,
      start_offset: effective_start_offset,
      end_offset: decl.span.end - visitor.file_span_start,
      description,
      target_type: target_type_string,
      target_type_node: parse_type_string(target_type_string),
      params,
      imports: visitor.import_map
   });

   return decl;
}