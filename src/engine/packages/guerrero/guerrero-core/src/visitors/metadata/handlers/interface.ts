'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/visitors/metadata/handlers/interface.ts
 */

import type * as swc from '@swc/core/index';

import type { InterfacePropertyMetadata } from '@eldritch-engine/type-utils/guerrero/index';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import { get_start_including_docs, extract_jsdoc_description } from '@self/visitors/utils/ast_helpers';
import { parse_type_string, type_node_to_string_unwrapped } from '@self/visitors/utils/type_resolution';

import type { ReflectMetadataVisitor } from '@self/visitors/reflect_metadata_visitor';

export function handle_interface_declaration(
   visitor: ReflectMetadataVisitor,
   decl: swc.TsInterfaceDeclaration
): swc.TsInterfaceDeclaration {
   const name = decl.id.value;
   const start_offset = decl.span.start - visitor.file_span_start;
   const effective_start_offset = get_start_including_docs(visitor.source_code, start_offset);

   const description = visitor.z_$capture_docs ? extract_jsdoc_description(visitor.source_code, start_offset) : undefined;
   const start_loc = visitor.source_map.get_location(effective_start_offset);
   const end_loc = visitor.source_map.get_location(decl.span.end - visitor.file_span_start);

   const properties: InterfacePropertyMetadata[] = [];
   const extends_types: string[] = [];

   if (decl.extends) {
      for (const ext of decl.extends) {
         // @ts-expect-error
         const raw_type = ext as swc.TsType;
         const { type_string } = type_node_to_string_unwrapped(visitor, raw_type);

         extends_types.push(type_string);
      }
   }

   let prop_index = 0;

   for (const member of decl.body.body) {
      if (
         member.type === 'TsPropertySignature'
         && member.key.type === 'Identifier'
      ) {
         const prop_name = member.key.value;

         let prop_type = 'any';
         let prop_type_node: TypeNode = {
            kind: 'unknown',
            raw: 'any'
         };

         if (member.typeAnnotation) {
            const raw_type = member.typeAnnotation.typeAnnotation;
            const { type_string } = type_node_to_string_unwrapped(visitor, raw_type);

            prop_type = type_string;
            prop_type_node = parse_type_string(prop_type);
         }

         const prop_start_offset = member.span.start - visitor.file_span_start;
         const prop_end_offset = member.span.end - visitor.file_span_start;
         const prop_desc = visitor.z_$capture_docs ? extract_jsdoc_description(visitor.source_code, prop_start_offset) : undefined;
         const prop_start_loc = visitor.source_map.get_location(prop_start_offset);
         const prop_end_loc = visitor.source_map.get_location(prop_end_offset);

         properties.push({
            name: prop_name,
            property_key: prop_name,
            type_string: prop_type,
            type: prop_type,
            type_node: prop_type_node,
            order: prop_index++,
            is_optional: member.optional,
            is_readonly: member.readonly,
            description: prop_desc,
            start_line: prop_start_loc.line,
            start_column: prop_start_loc.column,
            end_line: prop_end_loc.line,
            end_column: prop_end_loc.column,
            start_offset: prop_start_offset,
            end_offset: prop_end_offset
         });
      }
   }

   visitor.collected_interfaces.push({
      name,
      file_path: visitor.file_path,
      start_line: start_loc.line,
      start_column: start_loc.column,
      end_line: end_loc.line,
      end_column: end_loc.column,
      start_offset: effective_start_offset,
      end_offset: decl.span.end - visitor.file_span_start,
      description,
      properties,
      extends: extends_types.length > 0
         ? extends_types
         : undefined,
      imports: visitor.import_map,
      validation: 'loose'
   });

   return decl;
}