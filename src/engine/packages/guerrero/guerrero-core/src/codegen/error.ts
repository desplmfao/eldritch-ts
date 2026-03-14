'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/codegen/error.ts
 */

export class CodegenError extends Error {
   constructor(
      message: string,
      readonly file_path: string,
      readonly class_name?: string,
      readonly property_key?: string | symbol
   ) {
      let full_message = `[guerrero codegen] ${message} in file '${file_path}'`;

      if (class_name) {
         full_message += ` for class '${class_name}'`;
      }

      if (property_key) {
         full_message += ` on property '${String(property_key)}'`;
      }

      super(full_message);

      this.name = 'CodegenError';
   }
}