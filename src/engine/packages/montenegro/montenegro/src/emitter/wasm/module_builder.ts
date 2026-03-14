'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/emitter/wasm/module_builder.ts
 */

import { BinaryWriter } from '@self/emitter/wasm/binary_writer';

export enum SectionId {
   Type = 1,
   Import = 2,
   Function = 3,
   Table = 4,
   Memory = 5,
   Global = 6,
   Export = 7,
   Start = 8,
   Element = 9,
   Code = 10,
   Data = 11
}

export class ModuleBuilder {
   writer = new BinaryWriter();

   constructor() {
      this.writer.write_bytes([0x00, 0x61, 0x73, 0x6D]);
      this.writer.write_bytes([0x01, 0x00, 0x00, 0x00]);
   }

   write_section(id: SectionId, payload: Uint8Array): void {
      if (payload.length === 0) {
         return;
      }

      this.writer.write_byte(id);
      this.writer.write_uleb128(payload.length);
      this.writer.write_bytes(payload);
   }

   get_buffer(): Uint8Array {
      return this.writer.buffer;
   }

   static create_vector(items: Uint8Array[]): Uint8Array {
      const writer = new BinaryWriter();

      writer.write_uleb128(items.length);

      for (const item of items) {
         writer.write_bytes(item);
      }

      return writer.buffer;
   }
}