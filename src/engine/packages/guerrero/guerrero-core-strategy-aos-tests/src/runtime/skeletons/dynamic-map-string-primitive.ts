'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/skeletons/dynamic-map-string-primitive.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IAllocator, Pointer, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';
import type { IMemoryViews } from '@eldritch-engine/type-utils/guerrero/views';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { DynamicMapStringPrimitive } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/map/dynamic-map-string-primitive';
import { PrimitiveView } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/fixed/fixed-primitive';

export class MockU32View extends PrimitiveView<number> {
   static override readonly z_$schema: SchemaLayout = {
      class_name: MockU32View.name,
      total_size: 4,
      alignment: 4,
      has_dynamic_data: false,
      properties: [],
   };

   override get value(): number {
      return this.z_$views.u32[this.z_$byte_offset >> 2]!;
   }

   override set value(v: number) {
      this.z_$views.u32[this.z_$byte_offset >> 2] = v;
   }
}

export class MockMapStringU32 extends DynamicMapStringPrimitive<number, MockU32View> {
   static override readonly z_$schema: SchemaLayout = {
      class_name: MockMapStringU32.name,
      total_size: POINTER_SIZE,
      alignment: POINTER_SIZE,
      has_dynamic_data: true,
      properties: [],
   };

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
         MockU32View
      );
   }

   get z_$value_size(): number {
      return 4;
   }

   get z_$value_alignment(): number {
      return 4;
   }

   z_$read_value(views: IMemoryViews, o: Pointer): number {
      return views.u32[o >> 2]!;
   };

   z_$write_value(views: IMemoryViews, o: Pointer, v: number) {
      views.u32[o >> 2] = v;
   };
}

export function make_test() {
   describe('runtime skeletons - DynamicMapStringPrimitive', () => {
      const ALLOCATOR_POOL_SIZE = 1024 * 64;
      const VIEW_CONTAINER_BUFFER_SIZE = 256;

      let allocator: IAllocator;
      let view_container_buffer: ArrayBuffer;
      let dyn_map: MockMapStringU32;

      before_each(() => {
         const allocator_pool_buffer = new ArrayBuffer(ALLOCATOR_POOL_SIZE);

         allocator = new TlsfAllocator(allocator_pool_buffer, 0, ALLOCATOR_POOL_SIZE);
         view_container_buffer = new ArrayBuffer(VIEW_CONTAINER_BUFFER_SIZE);
         dyn_map = new MockMapStringU32(view_container_buffer, 0, allocator);
      });

      it('should set and get primitive values', () => {
         dyn_map.set('score', 12345);

         expect(dyn_map.size).to_be(1, 'map size should be 1 after setting string key');
         expect(dyn_map.get('score')).to_be(12345, 'retrieved primitive value for string key should match');
      });

      it('should update an existing primitive value', () => {
         dyn_map.set('health', 100);
         dyn_map.set('health', 90);

         expect(dyn_map.size).to_be(1, 'map size should remain 1 after updating primitive value for string key');
         expect(dyn_map.get('health')).to_be(90, 'primitive value should be updated correctly');
      });

      it('should handle many items, causing rehashing', () => {
         for (let i = 0; i < 50; i++) {
            dyn_map.set(`key_${i}`, i);
         }

         expect(dyn_map.size).to_be(50, 'map size should track many insertions through expansion');
         expect(dyn_map.get('key_33')).to_be(33, 'correct value retrieved for string key after table rehash');
      });

      it('should iterate over entries with primitive values', () => {
         dyn_map.set('a', 1);
         dyn_map.set('b', 2);

         const entries = [...dyn_map.entries()];
         expect(entries).to_contain_equal(['a', 1], 'iterator should contain entry for key "a"');
         expect(entries).to_contain_equal(['b', 2], 'iterator should contain entry for key "b"');
      });

      it('should handle emplace correctly', () => {
         const view = dyn_map.emplace('mana');
         expect(view).to_be_instance_of(MockU32View, 'emplaced result for string key should be a primitive view');
         expect(dyn_map.has('mana')).to_be(true, 'string key should exist after emplace');

         expect(view.value).to_be(0, 'emplaced primitive value should be zeroed');
         expect(dyn_map.get('mana')).to_be(0, 'lookup check for default empty emplaced primitive');

         view.value = 50;
         expect(dyn_map.get('mana')).to_be(50, 'lookup should reflect primitive update through emplaced view');

         const same_view = dyn_map.emplace('mana');
         expect(same_view.value).to_be(50, 're-emplace should return view to existing primitive data');
      });

      describe('deep equality and hashing', () => {
         let other_map: MockMapStringU32;

         before_each(() => {
            other_map = new MockMapStringU32(new ArrayBuffer(256), 0, allocator);
         });

         it('should be equal if contents are identical', () => {
            dyn_map.set('k1', 10);
            dyn_map.set('k2', 20);

            other_map.set('k1', 10);
            other_map.set('k2', 20);

            expect(dyn_map.z_$equals(other_map)).to_be(true, 'maps with identical string-primitive entries should be equal');
            expect(dyn_map.z_$hash()).to_be(other_map.z_$hash(), 'hashes for identical string-primitive maps should match');
         });

         it('should not be equal if value differs', () => {
            dyn_map.set('k1', 10);
            other_map.set('k1', 99);

            expect(dyn_map.z_$equals(other_map)).to_be(false, 'maps with different primitive values for string keys should not be equal');
         });
      });
   });
}