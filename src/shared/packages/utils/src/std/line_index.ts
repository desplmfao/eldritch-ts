'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/utils/src/std/line_index.ts
 */

import { binary_search_by_key } from '@self/std/algorithms/binary_search';

export interface LineInfo {
   /** 0-indexed line number */
   readonly line: number;
   /** 0-indexed column number */
   readonly column: number;
   /** starting byte offset of the line */
   readonly line_start: number;
   /** text content of the line (excluding newline characters) */
   readonly text: string;
}

export class LineIndex {
   readonly line_starts: number[];
   readonly content: string;

   constructor(
      content: string
   ) {
      this.content = content;

      let i = 0;

      const starts: number[] = [0];
      const len = content.length;

      while (i < len) {
         const char = content[i];

         if (char === '\n') {
            starts.push(i + 1);
         } else if (char === '\r') {
            if (
               i + 1 < len
               && content[i + 1] === '\n'
            ) {
               i++;
            }

            starts.push(i + 1);
         }

         i++;
      }

      this.line_starts = starts;
   }

   /**
    * retrieves line and column info for a given character offset
    * 
    * note: this implementation assumes character offsets
    *
    * byte reconciliation must happen before calling this
    */
   get_line_info(offset: number): LineInfo | undefined {
      if (
         offset < 0
         || offset > this.content.length
      ) {
         return;
      }

      const search = binary_search_by_key(this.line_starts, offset, (val) => val);
      const line_idx = search.found ? search.index : search.index - 1;

      const line_start = this.line_starts[line_idx]!;
      const line_end = line_idx + 1 < this.line_starts.length
         ? this.line_starts[line_idx + 1]!
         : this.content.length;

      let text = this.content.substring(line_start, line_end);

      if (text.endsWith('\n')) {
         text = text.slice(0, -1);
      }

      if (text.endsWith('\r')) {
         text = text.slice(0, -1);
      }

      return {
         line: line_idx,
         column: offset - line_start,
         line_start,
         text
      };
   }

   get total_lines(): number {
      return this.line_starts.length;
   }
}