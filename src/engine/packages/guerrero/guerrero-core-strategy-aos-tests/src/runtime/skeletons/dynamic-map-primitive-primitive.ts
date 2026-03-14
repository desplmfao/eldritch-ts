'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/skeletons/dynamic-map-primitive-primitive.ts
 */

import { describe, it, expect, before_each, spy_on } from '@eldritch-engine/test/index';

import type { IAllocator, Pointer, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { LITTLE_ENDIAN, POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { DynamicMapPrimitivePrimitive } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/map/dynamic-map-primitive-primitive';
import { PrimitiveView } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/fixed/fixed-primitive';
import type { IMemoryViews } from '@eldritch-engine/type-utils/guerrero/views';

export class MockI16View extends PrimitiveView<number> {
   static override readonly z_$schema: SchemaLayout = {
      class_name: MockI16View.name,
      total_size: 2,
      alignment: 2,
      has_dynamic_data: false,
      properties: []
   };

   override get value(): number {
      return this.z_$views.i16[this.z_$byte_offset >> 1]!;
   }

   override set value(v: number) {
      this.z_$views.i16[this.z_$byte_offset >> 1] = v;
   }
}

export class MockF64View extends PrimitiveView<number> {
   static override readonly z_$schema: SchemaLayout = {
      class_name: MockF64View.name,
      total_size: 8,
      alignment: 8,
      has_dynamic_data: false,
      properties: []
   };

   override get value(): number {
      return this.z_$views.f64[this.z_$byte_offset >> 3]!;
   }

   override set value(v: number) {
      this.z_$views.f64[this.z_$byte_offset >> 3] = v;
   }
}

export class MockMapI16ToF64 extends DynamicMapPrimitivePrimitive<number, MockI16View, number, MockF64View> {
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
         MockI16View,
         MockF64View
      );
   }

   get z_$key_size(): number {
      return 2;
   }

   get z_$key_alignment(): number {
      return 2;
   }

   z_$read_key(views: IMemoryViews, o: Pointer): number {
      return new MockI16View(
         views.data.buffer,
         o,
         undefined,
         //
         undefined,
         undefined,
         //
         false
      ).value;
   }

   z_$write_key(views: IMemoryViews, o: Pointer, v: number): void {
      new MockI16View(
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

   z_$hash_key(key: number): number {
      return key | 0;
   }

   get z_$value_size(): number {
      return 8;
   }

   get z_$value_alignment(): number {
      return 8;
   }

   z_$read_value(views: IMemoryViews, o: Pointer): number {
      return views.f64[o >> 3]!;
   };

   z_$write_value(views: IMemoryViews, o: Pointer, v: number): void {
      views.f64[o >> 3] = v;
   }
}

export function make_test() {
   describe('runtime skeletons - DynamicMapPrimitivePrimitive', () => {
      let allocator: IAllocator;
      let dyn_map: MockMapI16ToF64;

      before_each(() => {
         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 64));
         dyn_map = new MockMapI16ToF64(new ArrayBuffer(POINTER_SIZE), 0, allocator);
      });

      it('should set and get primitive values', () => {
         dyn_map.set(100, 123.456);
         dyn_map.set(-200, -789.123);

         expect(dyn_map.size).to_be(2, 'map size should be 2 after initial sets');
         expect(dyn_map.get(100)).to_be_close_to(123.456, 3, 'retrieved value for positive key should match');
         expect(dyn_map.get(-200)).to_be_close_to(-789.123, 3, 'retrieved value for negative key should match');
      });

      it('should update an existing primitive value', () => {
         dyn_map.set(50, 1.0);
         dyn_map.set(50, 2.5);

         expect(dyn_map.size).to_be(1, 'map size should remain 1 after updating an existing key');
         expect(dyn_map.get(50)).to_be(2.5, 'value should be updated correctly on key collision');
      });

      it('should handle many items, causing rehashing', () => {
         for (let i = -25; i < 25; i++) {
            dyn_map.set(i, i * 1.1);
         }

         expect(dyn_map.size).to_be(50, 'map size should match total insertions after rehash');
         expect(dyn_map.get(10)).to_be_close_to(11.0, 2, 'lookup check for positive key after internal table expansion');
         expect(dyn_map.get(-10)).to_be_close_to(-11.0, 2, 'lookup check for negative key after internal table expansion');
      });

      it('should iterate over entries with primitive values', () => {
         dyn_map.set(1, 1.1);
         dyn_map.set(2, 2.2);

         const entries = new Map(dyn_map.entries());
         expect(entries.get(1)).to_be_close_to(1.1, 2, 'iterator should contain correct value for key 1');
         expect(entries.get(2)).to_be_close_to(2.2, 2, 'iterator should contain correct value for key 2');
      });

      it('should handle emplace correctly', () => {
         const view = dyn_map.emplace(42);
         expect(view).to_be_instance_of(MockF64View, 'emplaced result should be a primitive view of the value type');
         expect(dyn_map.has(42)).to_be(true, 'key should exist in map after emplace call');

         expect(view.value).to_be(0, 'initial emplaced primitive value should be zero-initialized');
         expect(dyn_map.get(42)).to_be(0, 'lookup check for default empty emplaced primitive');

         view.value = 3.14;
         expect(dyn_map.get(42)).to_be(3.14, 'map lookup should reflect updates made through the emplaced view');

         const same_view = dyn_map.emplace(42);
         expect(same_view.value).to_be(3.14, 're-emplacing existing key should return view to existing data');
      });

      it('should clear all items and free their memory', () => {
         dyn_map.set(1, 1.1);
         dyn_map.set(2, 2.2);
         dyn_map.set(3, 3.3);

         const free_spy = spy_on(allocator, 'free');
         dyn_map.clear();

         expect(dyn_map.size).to_be(0, 'map size should be 0 after clear');
         expect(dyn_map.has(1)).to_be(false, 'key 1 should be removed after clear');
         expect(dyn_map.has(2)).to_be(false, 'key 2 should be removed after clear');
         expect(dyn_map.has(3)).to_be(false, 'key 3 should be removed after clear');

         expect(free_spy.mock.calls.length).to_be(0, 'zero heap blocks should be freed for primitive flat map entries');
         free_spy.mock_restore();
      });

      describe('deep equality and hashing', () => {
         let other_map: MockMapI16ToF64;

         before_each(() => {
            other_map = new MockMapI16ToF64(new ArrayBuffer(POINTER_SIZE), 0, allocator);
         });

         it('should be equal if contents are identical', () => {
            dyn_map.set(1, 1.1);
            dyn_map.set(2, 2.2);

            other_map.set(1, 1.1);
            other_map.set(2, 2.2);

            expect(dyn_map.z_$equals(other_map)).to_be(true, 'maps with identical primitive entries should be equal');
            expect(dyn_map.z_$hash()).to_be(other_map.z_$hash(), 'hashes for identical primitive maps should match');
         });

         it('hashing should be order independent', () => {
            dyn_map.set(1, 1.1);
            dyn_map.set(2, 2.2);

            other_map.set(2, 2.2);
            other_map.set(1, 1.1);

            expect(dyn_map.z_$hash()).to_be(other_map.z_$hash(), 'map hashing should be order-independent for primitive keys/values');
            expect(dyn_map.z_$equals(other_map)).to_be(true, 'map equality should be order-independent');
         });

         it('should not be equal if sizes differ', () => {
            dyn_map.set(1, 1.1);
            other_map.set(1, 1.1);
            other_map.set(2, 2.2);

            expect(dyn_map.z_$equals(other_map)).to_be(false, 'maps with different entry counts should not be equal');
         });

         it('should not be equal if keys differ', () => {
            dyn_map.set(1, 1.1);
            other_map.set(2, 1.1);

            expect(dyn_map.z_$equals(other_map)).to_be(false, 'maps with different keys should not be equal');
         });

         it('should not be equal if values differ', () => {
            dyn_map.set(1, 1.1);
            other_map.set(1, 9.9);

            expect(dyn_map.z_$equals(other_map)).to_be(false, 'maps with different values for the same key should not be equal');
            expect(dyn_map.z_$hash()).not.to_be(other_map.z_$hash(), 'hashes should differ for maps with different values');
         });
      });
   });
}