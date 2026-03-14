'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/skeletons/dynamic-map-primitive-string.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IAllocator, Pointer, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';
import type { IMemoryViews } from '@eldritch-engine/type-utils/guerrero/views';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { LITTLE_ENDIAN, POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { DynamicString } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/dynamic-string';
import { DynamicMapPrimitiveString } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/map/dynamic-map-primitive-string';
import { PrimitiveView } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/fixed/fixed-primitive';

export class MockU64View extends PrimitiveView<bigint> {
   static override readonly z_$schema: SchemaLayout = {
      class_name: MockU64View.name,
      total_size: 8,
      alignment: 8,
      has_dynamic_data: false,
      properties: []
   };

   override get value(): bigint {
      return this.z_$views.u64[this.z_$byte_offset >> 3]!;
   }

   override set value(v: bigint) {
      this.z_$views.u64[this.z_$byte_offset >> 3] = v;
   }
}

export class MockMapU64ToString extends DynamicMapPrimitiveString<bigint, MockU64View> {
   constructor(
      buffer: ArrayBufferLike,
      byte_offset: Pointer,
      allocator: IAllocator
   ) {
      super(
         buffer,
         byte_offset,
         allocator,
         //
         undefined,
         undefined,
         //
         false,
         //
         MockU64View,
         DynamicString
      );
   }

   get z_$key_size(): number {
      return 8;
   }

   get z_$key_alignment(): number {
      return 8;
   }

   z_$read_key(views: IMemoryViews, o: Pointer): bigint {
      return new MockU64View(
         views.data.buffer,
         o,
         undefined,
         //
         undefined,
         undefined,
         //
         false
      ).value;
   };

   z_$write_key(views: IMemoryViews, o: Pointer, v: bigint): void {
      new MockU64View(
         views.data.buffer,
         o,
         undefined,
         //
         undefined,
         undefined,
         //
         false
      ).value = v;
   };

   z_$hash_key(key: bigint): number {
      const upper = Number((key >> 32n) & 0xFFFFFFFFn);
      const lower = Number(key & 0xFFFFFFFFn);

      return (upper ^ lower) | 0;
   }
}

export function make_test() {
   describe('runtime skeletons - DynamicMapPrimitiveString', () => {
      let allocator: IAllocator;
      let dyn_map: MockMapU64ToString;

      before_each(() => {
         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 64));
         dyn_map = new MockMapU64ToString(new ArrayBuffer(POINTER_SIZE), 0, allocator);
      });

      it('should set and get string values with bigint keys', () => {
         const key1 = 12345678901234567890n;
         const key2 = 9876543210987654321n;
         dyn_map.set(key1, 'value one');
         dyn_map.set(key2, 'value two');

         expect(dyn_map.size).to_be(2, 'map size should be 2 after bigint-keyed sets');
         expect(dyn_map.get(key1)).to_be('value one', 'retrieved dynamic string for bigint key 1 should match');
         expect(dyn_map.get(key2)).to_be('value two', 'retrieved dynamic string for bigint key 2 should match');
      });

      it('should update an existing string value', () => {
         const key = 1n;
         dyn_map.set(key, 'first');
         dyn_map.set(key, 'second');

         expect(dyn_map.size).to_be(1, 'map size should remain 1 after string value update');
         expect(dyn_map.get(key)).to_be('second', 'dynamic string should be updated correctly for bigint key');
      });

      it('should handle many items, causing rehashing', () => {
         for (let i = 0; i < 50; i++) {
            dyn_map.set(BigInt(i), `value_${i}`);
         }

         expect(dyn_map.size).to_be(50, 'map size should track many string insertions through rehash');
         expect(dyn_map.get(33n)).to_be('value_33', 'correct string retrieved for bigint key after expansion');
      });

      it('should handle emplace correctly', () => {
         const key = 100n;
         const view = dyn_map.emplace(key);
         expect(view).to_be_instance_of(DynamicString, 'emplaced result for primitive key should be a DynamicString view');
         expect(dyn_map.has(key)).to_be(true, 'bigint key should exist after emplace');

         expect(view.value).to_be('', 'emplaced dynamic string should be initialized to empty');
         expect(dyn_map.get(key)).to_be('', 'lookup check for default empty emplaced string');

         view.value = 'a new string';
         expect(dyn_map.get(key)).to_be('a new string', 'lookup should reflect string update through emplaced view');

         const same_view = dyn_map.emplace(key);
         expect(same_view.value).to_be('a new string', 're-emplace should return view to existing dynamic string data');
      });

      describe('deep equality and hashing', () => {
         let other_map: MockMapU64ToString;

         before_each(() => {
            other_map = new MockMapU64ToString(new ArrayBuffer(POINTER_SIZE), 0, allocator);
         });

         it('should be equal if contents are identical', () => {
            dyn_map.set(100n, 'hello');
            dyn_map.set(200n, 'world');

            other_map.set(100n, 'hello');
            other_map.set(200n, 'world');

            expect(dyn_map.z_$equals(other_map)).to_be(true, 'primitive-string maps with same entries should be equal');
            expect(dyn_map.z_$hash()).to_be(other_map.z_$hash(), 'hashes for identical primitive-string maps should match');
         });

         it('hashing should be order independent', () => {
            dyn_map.set(1n, 'A');
            dyn_map.set(2n, 'B');

            other_map.set(2n, 'B');
            other_map.set(1n, 'A');

            expect(dyn_map.z_$hash()).to_be(other_map.z_$hash(), 'hashing for primitive-string maps should be order-independent');
            expect(dyn_map.z_$equals(other_map)).to_be(true, 'equality for primitive-string maps should be order-independent');
         });

         it('should not be equal if values differ', () => {
            dyn_map.set(1n, 'A');
            other_map.set(1n, 'B');

            expect(dyn_map.z_$equals(other_map)).to_be(false, 'maps with different dynamic string values should not be equal');
         });
      });
   });
}