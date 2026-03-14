'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/type-utils/src/guerrero/views.ts
 */

export interface IMemoryViews {
   readonly u8: Uint8Array;
   readonly u16: Uint16Array;
   readonly u32: Uint32Array;
   readonly u64: BigUint64Array;
   readonly i8: Int8Array;
   readonly i16: Int16Array;
   readonly i32: Int32Array;
   readonly i64: BigInt64Array;
   readonly f32: Float32Array;
   readonly f64: Float64Array;
   readonly data: DataView;
}

const memory_views_cache = new WeakMap<ArrayBufferLike, IMemoryViews>();

/**
 * retrieves or creates a complete set of typed array views for a given buffer
 *
 * @param buffer - the array buffer or shared array buffer to map
 */
export function get_memory_views(
   buffer: ArrayBufferLike
): IMemoryViews {
   let views = memory_views_cache.get(buffer);

   if (!views) {
      views = {
         u8: new Uint8Array(buffer),
         u16: new Uint16Array(buffer, 0, Math.floor(buffer.byteLength / 2)),
         u32: new Uint32Array(buffer, 0, Math.floor(buffer.byteLength / 4)),
         u64: new BigUint64Array(buffer, 0, Math.floor(buffer.byteLength / 8)),
         i8: new Int8Array(buffer),
         i16: new Int16Array(buffer, 0, Math.floor(buffer.byteLength / 2)),
         i32: new Int32Array(buffer, 0, Math.floor(buffer.byteLength / 4)),
         i64: new BigInt64Array(buffer, 0, Math.floor(buffer.byteLength / 8)),
         f32: new Float32Array(buffer, 0, Math.floor(buffer.byteLength / 4)),
         f64: new Float64Array(buffer, 0, Math.floor(buffer.byteLength / 8)),
         data: new DataView(buffer)
      };

      memory_views_cache.set(buffer, views);
   }

   return views;
}