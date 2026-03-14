'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/visitors/metadata/handlers/enum.ts
 */

import type * as swc from '@swc/core/index';

import { get_start_including_docs, extract_jsdoc_description } from '@self/visitors/utils/ast_helpers';

import type { ReflectMetadataVisitor } from '@self/visitors/reflect_metadata_visitor';

export function handle_enum_declaration(
   visitor: ReflectMetadataVisitor,
   //
   decl: swc.TsEnumDeclaration
): swc.TsEnumDeclaration {
   let next_auto_value = 0;

   const enum_name = decl.id.value;
   const enum_members: { name: string; value: number; }[] = [];

   for (const member of decl.members) {
      if (member.id.type !== 'Identifier') {
         if (!visitor.is_in_test_file) {
            visitor.warn_fn(`unsupported enum member name type '${member.id.type}' in enum '${enum_name}'`);
         }

         continue;
      }

      const member_name = member.id.value;
      let member_value: number;

      switch (true) {
         case (!member.init): {
            member_value = next_auto_value;

            break;
         }

         case (member.init!.type === 'NumericLiteral'): {
            member_value = member.init.value;

            break;
         }

         case (
            member.init!.type === 'UnaryExpression'
            && member.init.operator === '-'
            && member.init.argument.type === 'NumericLiteral'
         ): {
               member_value = -member.init.argument.value;

               break;
            }

         default: {
            visitor.warn_fn(
               `unsupported initializer type '${member.init.type}' for enum member '${enum_name}.${member_name}'. only numeric literals are supported`
            );

            continue;
         }
      }

      next_auto_value = member_value + 1;

      enum_members.push({
         name: member_name,
         value: member_value
      });
   }

   if (visitor.z_$verbose) {
      visitor.log_fn(`found enum: '${enum_name}'`);
   }

   if (
      visitor.collected_metadata.has(enum_name)
      && !visitor.is_in_test_file
   ) {
      visitor.warn_fn(`duplicate definition found for enum '${enum_name}'. the last one will be used`);
   }

   const raw_start_offset = decl.span.start - visitor.file_span_start;
   const effective_start_offset = get_start_including_docs(visitor.source_code, raw_start_offset);

   const description = visitor.z_$capture_docs ? extract_jsdoc_description(visitor.source_code, raw_start_offset) : undefined;

   const start_loc = visitor.source_map.get_location(effective_start_offset);
   const end_loc = visitor.source_map.get_location(decl.span.end - visitor.file_span_start);
   const start_offset = effective_start_offset;
   const end_offset = decl.span.end - visitor.file_span_start;

   visitor.collected_metadata.set(
      enum_name,
      {
         class_name: enum_name,
         properties: [],
         is_reflectable: false,
         is_exported: true,
         definition_type: 'enum',
         start_line: start_loc.line,
         start_column: start_loc.column,
         end_line: end_loc.line,
         end_column: end_loc.column,
         start_offset,
         end_offset,
         file_path: visitor.file_path,
         enum_members: enum_members,
         origin: visitor.file_origin,
         class_body_start: start_loc,
         class_body_end: end_loc,
         class_body_start_offset: start_offset,
         class_body_end_offset: end_offset,
         members: new Map(),
         description: description,
         imports: visitor.import_map
      }
   );

   return decl;
}