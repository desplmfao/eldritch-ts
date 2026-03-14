'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/visitors/metadata/handlers/function.ts
 */

import type * as swc from '@swc/core/index';

import { get_start_including_docs, extract_jsdoc_description } from '@self/visitors/utils/ast_helpers';
import { parse_type_string, type_node_to_string_unwrapped } from '@self/visitors/utils/type_resolution';

import type { ReflectMetadataVisitor } from '@self/visitors/reflect_metadata_visitor';

export function handle_function_declaration(
   visitor: ReflectMetadataVisitor,
   //
   decl: swc.FunctionDeclaration
): swc.FunctionDeclaration {
   if (!decl.identifier) {
      return decl;
   }

   const name = decl.identifier.value;
   const start_offset = decl.span.start - visitor.file_span_start;
   const effective_start_offset = get_start_including_docs(visitor.source_code, start_offset);

   const description = visitor.z_$capture_docs ? extract_jsdoc_description(visitor.source_code, start_offset) : undefined;
   const start_loc = visitor.source_map.get_location(effective_start_offset);
   const end_loc = visitor.source_map.get_location(decl.span.end - visitor.file_span_start);

   const parameters = decl.params
      .map((p) => {
         let param_name = 'unknown';
         let param_type = 'any';
         let is_optional = false;

         switch (p.pat.type) {
            case 'Identifier': {
               param_name = p.pat.value;
               is_optional = p.pat.optional;

               // @ts-expect-error
               if (p.pat.typeAnnotation) {
                  // @ts-expect-error
                  const raw_type = p.pat.typeAnnotation.typeAnnotation;
                  const { type_string } = type_node_to_string_unwrapped(visitor, raw_type);

                  param_type = type_string;
               }

               break;
            }

            case 'RestElement': {
               if (p.pat.argument.type === 'Identifier') {
                  param_name = `...${p.pat.argument.value}`;

                  if (p.pat.typeAnnotation) {
                     const raw_type = p.pat.typeAnnotation.typeAnnotation;
                     const { type_string } = type_node_to_string_unwrapped(visitor, raw_type);

                     param_type = type_string;
                  }
               }

               break;
            }
         }

         return {
            name: param_name,
            type: param_type,
            type_node: parse_type_string(param_type),
            is_optional
         };
      });

   let return_type = 'void';
   let return_type_source_path: string | undefined;
   let is_return_type_guerrero_wrapped = false;

   if (decl.returnType) {
      const raw_type = decl.returnType.typeAnnotation;
      const { type_string, final_node, unwrapped } = type_node_to_string_unwrapped(visitor, raw_type);

      return_type = type_string;
      is_return_type_guerrero_wrapped = unwrapped;

      if (
         final_node.type === 'TsTypeReference'
         && final_node.typeName.type === 'Identifier'
      ) {
         const canonical = visitor.registry.resolve_canonical_identifier(final_node.typeName.value, visitor.file_path);

         return_type_source_path = canonical.file_path;
      }
   }

   visitor.collected_functions.push({
      name,
      file_path: visitor.file_path,
      start_line: start_loc.line,
      start_column: start_loc.column,
      end_line: end_loc.line,
      end_column: end_loc.column,
      start_offset: effective_start_offset,
      end_offset: decl.span.end - visitor.file_span_start,
      description,
      parameters,
      return_type,
      return_type_source_path,
      is_return_type_guerrero_wrapped,
      return_type_node: parse_type_string(return_type),
      imports: visitor.import_map
   });

   return decl;
}