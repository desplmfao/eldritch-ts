'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-meitte/src/source.ts
 */

import type { SourceCode, SourceSpan, SpanContents } from '@eldritch-engine/type-utils/miette/protocol';

import { LineIndex } from '@eldritch-engine/utils/std/line_index';

export class NamedSource implements SourceCode {
   readonly name?: string;
   readonly content: string;
   readonly language?: string;

   index: LineIndex;

   constructor(
      name: string | undefined,
      content: string,
      language?: string
   ) {
      this.name = name;
      this.content = content;
      this.language = language;

      this.index = new LineIndex(content);
   }

   read_span(
      span: SourceSpan,
      //
      context_lines_before: number,
      context_lines_after: number
   ): SpanContents | null {
      if (
         span.offset < 0
         || span.offset > this.content.length
      ) {
         return null;
      }

      const start_line_info = this.index.get_line_info(span.offset);

      if (!start_line_info) {
         return null;
      }

      const start_line = Math.max(0, start_line_info.line - context_lines_before);
      const end_offset = Math.min(this.content.length, span.offset + span.length);
      const end_line_info = this.index.get_line_info(end_offset);

      if (!end_line_info) {
         return null;
      }

      const end_line = Math.min(this.index.total_lines - 1, end_line_info.line + context_lines_after);

      const actual_start_offset = this.index.line_starts[start_line]!;
      const actual_end_offset = start_line === this.index.total_lines - 1
         ? this.content.length
         : this.index.line_starts[end_line + 1] ?? this.content.length;

      const data = this.content.substring(actual_start_offset, actual_end_offset);

      return {
         data,
         span: {
            offset: actual_start_offset,
            length: actual_end_offset - actual_start_offset
         },
         line: start_line,
         column: 0,
         span_line: start_line_info.line,
         span_column: start_line_info.column,
         line_count: end_line - start_line + 1,
         name: this.name,
         language: this.language
      };
   }
}