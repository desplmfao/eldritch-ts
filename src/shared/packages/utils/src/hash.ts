'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/utils/src/hash.ts
 */

import { deep_equal } from '@self/std/object';

export const FNV_OFFSET_BASIS: number = 0x811c9dc5;
export const FNV_PRIME: number = 0x01000193;

/**
 * calculates fnv-1a 32-bit hash of a string
 */
export function hash_fnv1a(str: string): number {
   let hash: number = FNV_OFFSET_BASIS;

   for (let i: number = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, FNV_PRIME);
   }

   return hash;
}

/**
 * formats the hash into a short string (base 36)
 */
export function format_hash(hash: number): string {
   return `${(hash >>> 0).toString(36)}`;
}

export function hash_djb2(str: string): number {
   let hash = 5381;

   for (let i = 0; i < str.length; i++) {
      hash = (Math.imul(33, hash) + str.charCodeAt(i)) | 0;
   }

   return hash | 0;
}

/**
 * generates a 32-bit signed integer hash for any value, including deep hashing of objects and arrays
 */
export function deep_hash(val: any): number {
   if (val == null) {
      return 0;
   }

   if (typeof val === 'number') {
      return val | 0;
   }

   if (typeof val === 'boolean') {
      return val ? 1 : 0;
   }

   if (typeof val === 'string') {
      return hash_djb2(val);
   }

   if (typeof val === 'bigint') {
      return Number(val & 0xFFFFFFFFn) | 0;
   }

   if (typeof val.z_$hash === 'function') {
      return val.z_$hash() | 0;
   }

   let hash = 17;

   if (Array.isArray(val)) {
      for (let i = 0; i < val.length; i++) {
         hash = (Math.imul(31, hash) + deep_hash(val[i])) | 0;
      }

      return hash;
   }

   if (val instanceof Map) {
      for (const [k, v] of val.entries()) {
         // order independent
         hash = (hash ^ (deep_hash(k) ^ deep_hash(v))) | 0;
      }

      return hash;
   }

   if (val instanceof Set) {
      for (const v of val.values()) {
         hash = (hash ^ deep_hash(v)) | 0;
      }

      return hash;
   }

   if (typeof val === 'object') {
      const keys = Object.keys(val).sort();

      for (const key of keys) {
         hash = (Math.imul(31, hash) + hash_djb2(key)) | 0;
         hash = (Math.imul(31, hash) + deep_hash(val[key])) | 0;
      }

      return hash;
   }

   return 0;
}