'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/metadata.ts
 */

import type { IMemoryViews } from '@eldritch-engine/type-utils/guerrero/views';

export interface PrimitiveTypeDetails {
   data_type: 'integer' | 'float' | 'boolean';
   size: number;
   alignment: number;
   getter: string;
   setter: string;
   view_name: keyof IMemoryViews;
   shift: number;
   needs_little_endian_arg: boolean;
   min_value?: number | bigint;
   max_value?: number | bigint;
   ts_type: string;
}

export const PRIMITIVE_TYPE_DETAILS: ReadonlyMap<string, PrimitiveTypeDetails> = new Map([
   [
      'u8',
      {
         data_type: 'integer',
         size: 1,
         alignment: 1,
         getter: 'getUint8',
         setter: 'setUint8',
         view_name: 'u8',
         shift: 0,
         needs_little_endian_arg: false,
         min_value: 0x00,
         max_value: 0xFF,
         ts_type: 'number'
      }
   ],
   [
      'u16',
      {
         data_type: 'integer',
         size: 2,
         alignment: 2,
         getter: 'getUint16',
         setter: 'setUint16',
         view_name: 'u16',
         shift: 1,
         needs_little_endian_arg: true,
         min_value: 0x0000,
         max_value: 0xFFFF,
         ts_type: 'number'
      }
   ],
   [
      'u32',
      {
         data_type: 'integer',
         size: 4,
         alignment: 4,
         getter: 'getUint32',
         setter: 'setUint32',
         view_name: 'u32',
         shift: 2,
         needs_little_endian_arg: true,
         min_value: 0x00000000,
         max_value: 0xFFFFFFFF,
         ts_type: 'number'
      }
   ],
   [
      'u64',
      {
         data_type: 'integer',
         size: 8,
         alignment: 8,
         getter: 'getBigUint64',
         setter: 'setBigUint64',
         view_name: 'u64',
         shift: 3,
         needs_little_endian_arg: true,
         min_value: 0x0000000000000000n,
         max_value: 0xFFFFFFFFFFFFFFFFn,
         ts_type: 'bigint'
      }
   ],
   [
      'i8',
      {
         data_type: 'integer',
         size: 1,
         alignment: 1,
         getter: 'getInt8',
         setter: 'setInt8',
         view_name: 'i8',
         shift: 0,
         needs_little_endian_arg: false,
         min_value: -0x80,
         max_value: 0x7F,
         ts_type: 'number'
      }
   ],
   [
      'i16',
      {
         data_type: 'integer',
         size: 2,
         alignment: 2,
         getter: 'getInt16',
         setter: 'setInt16',
         view_name: 'i16',
         shift: 1,
         needs_little_endian_arg: true,
         min_value: -0x8000,
         max_value: 0x7FFF,
         ts_type: 'number'
      }
   ],
   [
      'i32',
      {
         data_type: 'integer',
         size: 4,
         alignment: 4,
         getter: 'getInt32',
         setter: 'setInt32',
         view_name: 'i32',
         shift: 2,
         needs_little_endian_arg: true,
         min_value: -0x80000000,
         max_value: 0x7FFFFFFF,
         ts_type: 'number'
      }
   ],
   [
      'i64',
      {
         data_type: 'integer',
         size: 8,
         alignment: 8,
         getter: 'getBigInt64',
         setter: 'setBigInt64',
         view_name: 'i64',
         shift: 3,
         needs_little_endian_arg: true,
         min_value: -0x8000000000000000n,
         max_value: 0x7FFFFFFFFFFFFFFFn,
         ts_type: 'bigint'
      }
   ],
   [
      'f32',
      {
         data_type: 'float',
         size: 4,
         alignment: 4,
         getter: 'getFloat32',
         setter: 'setFloat32',
         view_name: 'f32',
         shift: 2,
         needs_little_endian_arg: true,
         ts_type: 'number'
      }
   ],
   [
      'f64',
      {
         data_type: 'float',
         size: 8,
         alignment: 8,
         getter: 'getFloat64',
         setter: 'setFloat64',
         view_name: 'f64',
         shift: 3,
         needs_little_endian_arg: true,
         ts_type: 'number'
      }
   ],
   [
      'bool',
      {
         data_type: 'boolean',
         size: 1,
         alignment: 1,
         getter: 'getUint8',
         setter: 'setUint8',
         view_name: 'u8',
         shift: 0,
         needs_little_endian_arg: false,
         min_value: 0,
         max_value: 1,
         ts_type: 'boolean'
      }
   ],
]);

export const PRIMITIVE_TYPES: ReadonlySet<string> = new Set(PRIMITIVE_TYPE_DETAILS.keys());