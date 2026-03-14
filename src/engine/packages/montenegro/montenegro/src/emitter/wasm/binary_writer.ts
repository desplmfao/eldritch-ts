'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/emitter/wasm/binary_writer.ts
 */

export class BinaryWriter {
   bytes: number[] = [];

   get buffer(): Uint8Array {
      return new Uint8Array(this.bytes);
   }

   get length(): number {
      return this.bytes.length;
   }

   write_byte(byte: number): void {
      this.bytes.push(byte & 0xFF);
   }

   write_bytes(buffer: Uint8Array | number[]): void {
      for (let i = 0; i < buffer.length; i++) {
         this.write_byte(buffer[i]!);
      }
   }

   write_uleb128(value: number): void {
      let v = Math.floor(value);

      while (v >= 0x80) {
         this.write_byte((v & 0x7F) | 0x80);

         v >>= 7;
      }

      this.write_byte(v & 0x7F);
   }

   write_sleb128(value: number): void {
      let v = Math.floor(value);

      let more = true;

      while (more) {
         let byte = v & 0x7F;

         v >>= 7;

         if (
            (
               v === 0
               && (byte & 0x40) === 0
            )
            ||
            (v === -1
               && (byte & 0x40) !== 0
            )
         ) {
            more = false;
         } else {
            byte |= 0x80;
         }

         this.write_byte(byte);
      }
   }

   write_f32(value: number): void {
      const buf = new ArrayBuffer(4);

      new DataView(buf).setFloat32(0, value, true);

      this.write_bytes(new Uint8Array(buf));
   }

   write_f64(value: number): void {
      const buf = new ArrayBuffer(8);

      new DataView(buf).setFloat64(0, value, true);

      this.write_bytes(new Uint8Array(buf));
   }
}