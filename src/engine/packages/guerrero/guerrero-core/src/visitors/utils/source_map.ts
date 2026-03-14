'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/visitors/utils/source_map.ts
 */

import type { SourceLocation } from '@eldritch-engine/type-utils/guerrero/index';

export class SourceMap {
   private line_starts: number[] = [];
   private source_code: string;

   constructor(source_code: string) {
      this.source_code = source_code;

      this.z_$build_line_map();
   }

   get_location(offset: number): SourceLocation {
      if (offset < 0) {
         return {
            line: 1,
            column: 1
         };
      }

      let low = 0;
      let high = this.line_starts.length - 1;

      while (low <= high) {
         const mid = Math.floor((low + high) / 2);
         const start = this.line_starts[mid]!;

         if (start <= offset) {
            low = mid + 1;
         } else {
            high = mid - 1;
         }
      }

      const line_index = high; // 0-based index of the line
      const line_start_offset = this.line_starts[line_index]!;

      return {
         line: line_index + 1,
         column: (offset - line_start_offset) + 1
      };
   }

   z_$build_line_map() {
      this.line_starts = [0];
      let pos = 0;

      while ((pos = this.source_code.indexOf('\n', pos)) !== -1) {
         this.line_starts.push(pos + 1);

         pos++;
      }
   }
}