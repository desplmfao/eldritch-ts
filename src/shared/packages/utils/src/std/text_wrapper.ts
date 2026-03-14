'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/utils/src/std/text_wrapper.ts
 */

export class TextWrapper {
   /**
    * wraps text to a maximum width while preserving existing newlines
    * 
    * @param text the text to wrap
    * @param width the maximum characters per line
    * @param indent optional string to prepend to every line after the first
    */
   static wrap(
      text: string,
      width: number,
      indent: string = ''
   ): string {
      const lines = text.split(/\r?\n/);
      const wrapped_lines: string[] = [];

      for (const line of lines) {
         if (line.length <= width) {
            wrapped_lines.push(line);

            continue;
         }

         let current = line;
         let first_sub_line = true;

         while (current.length > 0) {
            const current_indent = first_sub_line ? '' : indent;
            const effective_width = width - current_indent.length;

            if (current.length <= effective_width) {
               wrapped_lines.push(current_indent + current);

               break;
            }

            let split_at = current.lastIndexOf(' ', effective_width);

            if (split_at === -1) {
               split_at = effective_width;
            }

            wrapped_lines.push(current_indent + current.substring(0, split_at).trimEnd());
            current = current.substring(split_at).trimStart();
            first_sub_line = false;
         }
      }

      return wrapped_lines.join('\n');
   }

   /**
    * calculates the visual width of a string, ignoring ansi escape sequences
    */
   static visual_width(text: string): number {
      return text.replace(/\u001b\[[0-9;]*m/g, '').length;
   }
}