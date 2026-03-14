'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/type-utils/src/montenegro/errors.ts
 */

export class MontenegroCompilerError extends Error {
   constructor(
      message: string,
      readonly file_path: string,
      readonly line?: number,
      readonly column?: number,
      readonly source_snippet?: string
   ) {
      let full_message = `[aot] ${message}\n   at ${file_path}`;

      if (line != null) {
         full_message += `:${line}:${column ?? 0}`;
      }

      if (source_snippet) {
         full_message += `\n\n   ${source_snippet}\n`;
      }

      super(full_message);

      this.name = 'MontenegroCompilerError';
   }
}