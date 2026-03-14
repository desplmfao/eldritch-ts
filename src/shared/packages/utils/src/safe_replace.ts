'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/utils/src/safe_replace.ts
 */

import { default as path } from 'node:path';

import type { CodeTransformation } from '@self/std/string';

export let CORRECTION_SEARCH_RADIUS = 64;

export function find_nearest_sequence(
   buffer: Uint8Array,
   sequence: Uint8Array,
   center_index: number,
   radius: number
): number | null {
   const start = Math.max(0, center_index - radius);
   const end = Math.min(buffer.length, center_index + radius + sequence.length);

   let best_index = -1;
   let min_dist = Number.MAX_SAFE_INTEGER;

   for (let i = start; i < end - sequence.length; i++) {
      let match = true;
      for (let j = 0; j < sequence.length; j++) {
         if (buffer[i + j] !== sequence[j]) {
            match = false;

            break;
         }
      }

      if (match) {
         const dist = Math.abs(i - center_index);

         if (dist < min_dist) {
            min_dist = dist;
            best_index = i;
         }
      }
   }

   return best_index !== -1
      ? best_index
      : null;
}

export function correct_transformations(
   sequence: Uint8Array,
   code_bytes: Uint8Array,
   transformations: CodeTransformation[],
   verbose: boolean,
   file_path: string
): CodeTransformation[] {
   const corrected: CodeTransformation[] = [];

   for (const t of transformations) {
      const is_full_string_replacement = t.text.startsWith(`'`)
         && t.text.endsWith(`'`);

      const found_idx = find_nearest_sequence(
         code_bytes,
         sequence,
         t.start,
         CORRECTION_SEARCH_RADIUS
      );

      if (found_idx === null) {
         if (verbose) {
            console.warn(`could not find '${sequence}' near offset ${t.start} in ${file_path}. skipping transformation`);
         }

         continue;
      }

      let new_start = t.start;
      let new_end = t.end;

      if (is_full_string_replacement) {
         const quote_byte = code_bytes[found_idx - 1];

         const is_valid_quote =
            quote_byte === 34 // '
            || quote_byte === 39 // '
            || quote_byte === 96; // `

         if (is_valid_quote) {
            new_start = found_idx - 1;
            new_end = found_idx + sequence.length + 1;
         } else {
            if (verbose) {
               console.warn(`found '${sequence}' at ${found_idx} but surrounding bytes were not quotes. using fuzzy detection`);
            }

            new_start = found_idx - 1;
            new_end = found_idx + sequence.length + 1;
         }
      } else {
         new_start = found_idx;
         new_end = found_idx + sequence.length;
      }

      if (
         verbose
         && (
            new_start !== t.start
            || new_end !== t.end
         )
      ) {
         console.debug(`corrected span drift in ${path.basename(file_path)}: [${t.start}, ${t.end}] -> [${new_start}, ${new_end}]`);
      }

      corrected.push({
         start: new_start,
         end: new_end,
         text: t.text
      });
   }

   return corrected;
}