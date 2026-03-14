'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/skeletons/fixed-array-primitive.ts
 */

import { describe, it, expect, before_each, spy_on } from '@eldritch-engine/test/index';

import type { IAllocator, Pointer, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';

import { FixedArrayPrimitive } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/fixed/array/fixed-array-primitive';
import { PrimitiveView } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/fixed/fixed-primitive';

export class MockF32View extends PrimitiveView<number> {
   static override readonly z_$schema: SchemaLayout = {
      class_name: MockF32View.name,
      total_size: 4,
      alignment: 4,
      has_dynamic_data: false,
      properties: []
   };

   override get value(): number {
      return this.z_$views.f32[this.z_$byte_offset >> 2]!;
   }

   override set value(v: number) {
      this.z_$views.f32[this.z_$byte_offset >> 2] = v;
   }
}

export class MockVec3View extends FixedArrayPrimitive<MockF32View, number, 3> {
   static override readonly z_$schema: SchemaLayout = {
      class_name: MockVec3View.name,
      total_size: 12,
      alignment: 4,
      has_dynamic_data: false,
      properties: []
   };

   constructor(
      buffer: ArrayBufferLike,
      byte_offset: Pointer,
      allocator?: IAllocator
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
         MockF32View,
         3
      );
   }

   get(index: number): number | undefined {
      return this.z_$get_element_view(index)?.value;
   }

   set(index: number, value: number): boolean {
      const view = this.z_$get_element_view(index);

      if (view) {
         view.value = value;

         return true;
      }

      return false;
   }
}

export function make_test() {
   describe('runtime skeletons - FixedArrayPrimitive', () => {
      let allocator: IAllocator;
      let test_view_buffer: ArrayBuffer;
      let vec3_array: MockVec3View;

      before_each(() => {
         const allocator_pool_buffer = new ArrayBuffer(1024 * 16);
         allocator = new TlsfAllocator(allocator_pool_buffer);
         test_view_buffer = new ArrayBuffer(256);
         vec3_array = new MockVec3View(test_view_buffer, 0, undefined);
      });

      it('should initialize with correct length', () => {
         expect(vec3_array.length).to_be(3, 'fixed array length should be 3');
      });

      it('should allow getting and setting elements', () => {
         vec3_array.set(0, 1.1);
         vec3_array.set(1, 2.2);
         vec3_array.set(2, 3.3);

         expect(vec3_array.get(0)).to_be_close_to(1.1, 2, 'index 0 should match set value');
         expect(vec3_array.get(1)).to_be_close_to(2.2, 2, 'index 1 should match set value');
         expect(vec3_array.get(2)).to_be_close_to(3.3, 2, 'index 2 should match set value');
      });

      it('should be iterable with for...of and spread', () => {
         vec3_array.set(0, 10);
         vec3_array.set(1, 20);
         vec3_array.set(2, 30);

         const collected: number[] = [];
         for (const val of vec3_array) {
            collected.push(val);
         }
         expect(collected).to_equal([10, 20, 30], 'for...of loop should yield all primitives in order');
         expect([...vec3_array]).to_equal([10, 20, 30], 'spread operator should match element content');
      });

      describe('iterators', () => {
         before_each(() => {
            vec3_array.set(0, 10);
            vec3_array.set(1, 20);
            vec3_array.set(2, 30);
         });

         it('values() should yield all values', () => {
            expect([...vec3_array.values()]).to_equal([10, 20, 30], 'values() iterator content match');
         });

         it('keys() should yield all indices', () => {
            expect([...vec3_array.keys()]).to_equal([0, 1, 2], 'keys() iterator content match');
         });

         it('entries() should yield [index, value] pairs', () => {
            expect([...vec3_array.entries()]).to_equal([[0, 10], [1, 20], [2, 30]], 'entries() iterator content match');
         });
      });

      describe('indexOf and includes', () => {
         before_each(() => {
            vec3_array.set(0, 10);
            vec3_array.set(1, 20);
            vec3_array.set(2, 10);
         });

         it('should find the index of a value', () => {
            expect(vec3_array.indexOf(20)).to_be(1, 'should find index of first occurrence');
         });

         it('should return -1 for a non-existent value', () => {
            expect(vec3_array.indexOf(99)).to_be(-1, 'should return -1 for missing value');
         });

         it('should respect fromIndex', () => {
            expect(vec3_array.indexOf(10, 1)).to_be(2, 'should find later occurrence when starting with offset');
         });

         it('should return true from includes() if value exists', () => {
            expect(vec3_array.includes(10)).to_be(true, 'includes() should return true for present member');
         });
      });

      it('z_$copy_from should copy values', () => {
         const source_buffer = new ArrayBuffer(MockVec3View.z_$schema.total_size);
         const source_vec3 = new MockVec3View(source_buffer, 0, undefined);
         source_vec3.set(0, 7);
         source_vec3.set(1, 8);
         source_vec3.set(2, 9);

         vec3_array.z_$copy_from(source_vec3);

         expect(vec3_array.get(0)).to_be(7, 'index 0 should match source after copy');
         expect(vec3_array.get(1)).to_be(8, 'index 1 should match source after copy');
         expect(vec3_array.get(2)).to_be(9, 'index 2 should match source after copy');
      });

      it('free() should be a nop for primitive elements without dynamic data', () => {
         const allocator_free_spy = spy_on(allocator, 'free');
         vec3_array.free();
         expect(allocator_free_spy).not.to_have_been_called('primitive arrays should not attempt to free elements from heap');
         allocator_free_spy.mock_restore();
      });

      describe('deep equality and hashing', () => {
         let other_vec3: MockVec3View;

         before_each(() => {
            const other_buf = new ArrayBuffer(12);
            other_vec3 = new MockVec3View(other_buf, 0, undefined);
         });

         it('should be equal if contents match', () => {
            vec3_array.set(0, 1);
            vec3_array.set(1, 2);
            vec3_array.set(2, 3);

            other_vec3.set(0, 1);
            other_vec3.set(1, 2);
            other_vec3.set(2, 3);

            expect(vec3_array.z_$equals(other_vec3)).to_be(true, 'primitive fixed arrays with same values should be equal');
            expect(vec3_array.z_$hash()).to_be(other_vec3.z_$hash(), 'hashes for identical primitive fixed arrays should match');
         });

         it('should not be equal if values differ', () => {
            vec3_array.set(0, 1);
            other_vec3.set(0, 2);

            expect(vec3_array.z_$equals(other_vec3)).to_be(false, 'value mismatch in primitive fixed array should cause inequality');
            expect(vec3_array.z_$hash()).not.to_be(other_vec3.z_$hash(), 'hashes should differ when primitive values differ');
         });
      });
   });
}