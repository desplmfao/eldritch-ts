'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/visitors/utils/ast_helpers.ts
 */

import type * as swc from '@swc/core/index';

export function is_whitespace_char(char: string): boolean {
   return char === ' '
      || char === '\t'
      || char === '\r'
      || char === '\n'
      || char === '\f';
}

export function get_start_including_docs(source_code: string, relative_span_start: number): number {
   const code_slice_before_node = source_code.substring(0, relative_span_start);
   let i = code_slice_before_node.length - 1;

   while (i >= 0 && is_whitespace_char(code_slice_before_node[i]!)) {
      i--;
   }

   if (
      i > 0
      && code_slice_before_node[i] === '/'
      && code_slice_before_node[i - 1] === '*'
   ) {
      const end_comment = i + 1;
      const start_comment = code_slice_before_node.lastIndexOf('/**', end_comment);

      if (start_comment !== -1) {
         return start_comment;
      }
   }

   return relative_span_start;
}

export function extract_jsdoc_description(
   source_code: string,
   relative_span_start: number
): string | undefined {
   const code_slice_before_node = source_code.substring(0, relative_span_start);

   const last_jsdoc_end_index = code_slice_before_node.lastIndexOf('*/');

   if (last_jsdoc_end_index === -1) {
      return;
   }

   const last_jsdoc_start_index = code_slice_before_node.lastIndexOf('/**', last_jsdoc_end_index);

   if (last_jsdoc_start_index === -1) {
      return;
   }

   const content_between = code_slice_before_node.substring(last_jsdoc_end_index + 2);

   if (content_between.trim() !== '') {
      return;
   }

   const comment_content = code_slice_before_node.substring(last_jsdoc_start_index + 3, last_jsdoc_end_index);
   const cleaned_lines = comment_content
      .split('\n')
      .map(line => line.trim().replace(/^\* ?/, ''))
      .filter(line => !line.trim().startsWith('@'));

   const description = cleaned_lines.join('\n').trim();

   return description || undefined;
}

export function type_node_to_string(
   source_code: string,
   file_span_start: number,
   node: swc.TsType
): string {
   switch (node.type) {
      case 'TsTypeReference': {
         if (node.typeName.type === 'Identifier') {
            let type_name = node.typeName.value;

            if (node.typeParams) {
               const params = node.typeParams.params
                  .map((p) => type_node_to_string(source_code, file_span_start, p))
                  .join(', ');

               type_name += `<${params}>`;
            }

            return type_name;
         }

         break;
      }

      case 'TsArrayType': {
         const element_type = type_node_to_string(source_code, file_span_start, node.elemType);

         if (
            node.elemType.type === 'TsUnionType'
            || node.elemType.type === 'TsIntersectionType'
            || node.elemType.type === 'TsParenthesizedType'
         ) {
            return `(${element_type})[]`;
         }

         return `${element_type}[]`;
      }

      case 'TsKeywordType': {
         return node.kind;
      }

      case 'TsUnionType': {
         return node.types
            .map(t => type_node_to_string(source_code, file_span_start, t))
            .join(' | ');
      }

      case 'TsIntersectionType': {
         for (const t of node.types) {
            if (t.type === 'TsTypeLiteral') {
               const kind_member = t.members
                  .find(
                     (m): m is swc.TsPropertySignature =>
                        m.type === 'TsPropertySignature'
                        && m.key.type === 'Identifier'
                        && m.key.value === 'z_$kind'
                  );

               if (
                  kind_member
                  && kind_member.typeAnnotation?.typeAnnotation.type === 'TsLiteralType'
                  && kind_member.typeAnnotation.typeAnnotation.literal.type === 'StringLiteral'
               ) {
                  return kind_member.typeAnnotation.typeAnnotation.literal.value;
               }
            }
         }

         const is_metadata_object = (t: swc.TsType) => {
            if (t.type === 'TsTypeLiteral') {
               return t.members
                  .some((m) =>
                     m.type === 'TsPropertySignature'
                     && m.key.type === 'Identifier'
                     && (
                        m.key.value === 'z_$guerrero'
                        || m.key.value === 'z_$tddi'
                     )
                  );
            }

            return false;
         };

         const parts = node.types
            .filter((t) => !is_metadata_object(t))
            .map((t) => type_node_to_string(source_code, file_span_start, t))
            .filter((s) => s.length > 0 && s !== 'any');

         if (parts.length === 0) {
            return 'any';
         }

         if (parts.length === 1) {
            return parts[0]!;
         }

         return Array.from(new Set(parts)).join(' & ');
      }

      case 'TsTupleType': {
         return `[${node.elemTypes
            .map((et) => type_node_to_string(source_code, file_span_start, et.ty))
            .join(', ')}]`;
      }

      case 'TsParenthesizedType': {
         return `(${type_node_to_string(source_code, file_span_start, node.typeAnnotation)})`;
      }

      case 'TsLiteralType': {
         const literal = node.literal;

         switch (literal.type) {
            case 'NumericLiteral': {
               return String(literal.value);
            }

            case 'StringLiteral': {
               return `'${literal.value}'`;
            }

            case 'BooleanLiteral': {
               return String(literal.value);
            }

            case 'BigIntLiteral': {
               return `${literal.value}n`;
            }

            default: {
               return '';
            }
         }
      }

      default: {
         break;
      }
   }

   const start = node.span.start - file_span_start;
   const end = node.span.end - file_span_start;

   if (
      start >= 0
      && end <= source_code.length
   ) {
      return source_code.slice(start, end).trim();
   }

   return '';
}