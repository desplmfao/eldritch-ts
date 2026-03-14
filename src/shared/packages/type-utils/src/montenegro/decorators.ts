'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/type-utils/src/montenegro/decorators.ts
 */

export function WasmExport(export_name?: string) {
   return function (
      target: unknown,
      property_key?: string,
      descriptor?: PropertyDescriptor
   ) {
      // nop
   };
}

export function Inline() {
   return function (
      target: unknown,
      property_key?: string,
      descriptor?: PropertyDescriptor
   ) {
      // nop
   };
}

export function Cold() {
   return function (
      target: unknown,
      property_key?: string,
      descriptor?: PropertyDescriptor
   ) {
      // nop
   };
}