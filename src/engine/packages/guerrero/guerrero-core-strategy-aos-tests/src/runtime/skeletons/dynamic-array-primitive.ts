'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/skeletons/dynamic-array-primitive.ts
 */

import { describe, it, expect, before_each, spy_on } from '@eldritch-engine/test/index';

import type { IAllocator, IViewConstructor, Pointer, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { POINTER_SIZE, NULLPTR } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { DynamicArrayPrimitive } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/array/dynamic-array-primitive';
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

export class MockDynamicArrayU32 extends DynamicArrayPrimitive<MockU32View, number> {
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
         MockU32View as IViewConstructor<MockU32View>
      );
   }

   override get(index: number): number | undefined {
      return this.z_$get_element_view(index)?.value;
   }

   override set(index: number, value: number): boolean {
      if (index >= this.length) {
         this.length = index + 1;
      }

      const view = this.z_$get_element_view(index);

      if (view) {
         view.value = value;

         return true;
      }

      return false;
   }

   override push(...values: number[]): number {
      for (let i = 0; i < values.length; i++) {
         this.z_$push_new_slot().value = values[i]!;
      }

      return this.length;
   }
}

export function make_test() {
   describe('runtime skeletons - DynamicArrayPrimitive', () => {
      const ALLOCATOR_POOL_SIZE = 1024 * 64;

      let allocator: IAllocator;
      let view_container_buffer: ArrayBuffer;
      let dyn_array: MockDynamicArrayU32;

      before_each(() => {
         const allocator_pool_buffer = new ArrayBuffer(ALLOCATOR_POOL_SIZE);

         allocator = new TlsfAllocator(allocator_pool_buffer, 0, ALLOCATOR_POOL_SIZE);
         view_container_buffer = new ArrayBuffer(POINTER_SIZE);
         dyn_array = new MockDynamicArrayU32(view_container_buffer, 0, allocator);
      });

      it('should initialize empty', () => {
         expect(dyn_array.length).to_be(0, 'initial length should be zero');
      });

      it('should push values', () => {
         dyn_array.push(10, 20, 30);
         expect(dyn_array.length).to_be(3, 'length should be 3 after pushing 3 values');
         expect(dyn_array.get(0)).to_be(10, 'element 0 should match pushed value');
         expect(dyn_array.get(1)).to_be(20, 'element 1 should match pushed value');
         expect(dyn_array.get(2)).to_be(30, 'element 2 should match pushed value');
      });

      it('should pop values', () => {
         dyn_array.push(10, 20, 30);
         expect(dyn_array.pop()).to_be(30, 'popped element should be the last one added');
         expect(dyn_array.length).to_be(2, 'length should decrease after pop');
         expect(dyn_array.pop()).to_be(20, 'second pop should return the new last element');
         expect(dyn_array.length).to_be(1, 'length should decrease again');
         expect(dyn_array.pop()).to_be(10, 'third pop should return the last remaining element');
         expect(dyn_array.length).to_be(0, 'length should be 0 after all elements popped');
         expect(dyn_array.pop()).to_be_undefined('pop on empty array should return undefined');
      });

      it('should set values by index', () => {
         dyn_array.push(1, 2, 3);
         dyn_array.set(1, 99);
         expect(dyn_array.get(1)).to_be(99, 'element at index 1 should be updated');
         expect(dyn_array.length).to_be(3, 'length should be preserved after in-bounds index set');
      });

      it('should be iterable', () => {
         const values = [100, 200, 300];
         dyn_array.push(...values);
         const collected = [...dyn_array];
         expect(collected).to_equal(values, 'iterator should yield all elements in order');
      });

      describe('indexOf and includes', () => {
         before_each(() => {
            dyn_array.push(10, 20, 30, 20);
         });

         it('should find the first index of a value', () => {
            expect(dyn_array.indexOf(20)).to_be(1, 'indexOf should find the first occurrence');
         });

         it('should return -1 if the value is not found', () => {
            expect(dyn_array.indexOf(99)).to_be(-1, 'indexOf should return -1 for missing value');
         });

         it('should respect the fromIndex parameter', () => {
            expect(dyn_array.indexOf(20, 2)).to_be(3, 'indexOf should find the second occurrence with start offset');
         });

         it('should return true from includes() if the value exists', () => {
            expect(dyn_array.includes(30)).to_be(true, 'includes should return true for present value');
         });

         it('should return false from includes() if the value does not exist', () => {
            expect(dyn_array.includes(99)).to_be(false, 'includes should return false for missing value');
         });

         it('should handle fromIndex correctly in includes()', () => {
            expect(dyn_array.includes(10, 1)).to_be(false, 'includes should return false if value exists before start index');
            expect(dyn_array.includes(20, 2)).to_be(true, 'includes should return true if value exists at or after start index');
         });
      });

      describe('splice', () => {
         it('should remove elements and return them', () => {
            dyn_array.push(1, 2, 3, 4, 5);
            const removed = dyn_array.splice(1, 2);

            expect(dyn_array.length).to_be(3);
            expect([...dyn_array]).to_equal([1, 4, 5]);
            expect(removed).to_equal([2, 3]);
         });

         it('should insert elements', () => {
            dyn_array.push(1, 4);
            const removed = dyn_array.splice(1, 0, 2, 3);

            expect(removed.length).to_be(0);
            expect(dyn_array.length).to_be(4);
            expect([...dyn_array]).to_equal([1, 2, 3, 4]);
         });

         it('should handle negative start index', () => {
            dyn_array.push(1, 2, 3);
            const removed = dyn_array.splice(-1, 1);

            expect(removed).to_equal([3]);
            expect([...dyn_array]).to_equal([1, 2]);
         });
      });

      it('should free its memory', () => {
         dyn_array.push(1, 2, 3, 4, 5);

         const control_ptr = dyn_array.z_$control_block_ptr;
         const elements_ptr = dyn_array.z_$get_elements_buffer_ptr();
         expect(control_ptr).not.to_be(NULLPTR, 'control block pointer should be allocated');
         expect(elements_ptr).not.to_be(NULLPTR, 'elements buffer pointer should be allocated');

         dyn_array.free();
         expect(dyn_array.length).to_be(0, 'length should be reset to 0 after free');
         expect(dyn_array.z_$control_block_ptr).to_be(NULLPTR, 'control pointer should be nullified');

         const test_alloc = allocator.allocate(100);
         expect(test_alloc).not.to_be(NULLPTR, 'allocator should remain healthy after primitive array destruction');
      });

      it('free should not require freeing individual elements', () => {
         dyn_array.push(1, 2, 3);
         const free_spy = spy_on(allocator, 'free');
         dyn_array.free();

         expect(free_spy).to_have_been_called_times(2, 'exactly 2 free calls expected (control block and elements buffer)');
         free_spy.mock_restore();
      });

      describe('deep equality and hashing', () => {
         let other_array: MockDynamicArrayU32;

         before_each(() => {
            const other_buf = new ArrayBuffer(4);
            other_array = new MockDynamicArrayU32(other_buf, 0, allocator);
         });

         it('should be equal if contents and order match', () => {
            dyn_array.push(10, 20);
            other_array.push(10, 20);

            expect(dyn_array.z_$equals(other_array)).to_be(true, 'arrays with identical primitives should be equal');
            expect(dyn_array.z_$hash()).to_be(other_array.z_$hash(), 'hashes for identical primitive arrays should match');
         });

         it('should not be equal if order differs', () => {
            dyn_array.push(10, 20);
            other_array.push(20, 10);

            expect(dyn_array.z_$equals(other_array)).to_be(false, 'order mismatch should result in inequality');
            expect(dyn_array.z_$hash()).not.to_be(other_array.z_$hash(), 'hashes should differ when order differs');
         });

         it('should not be equal if size differs', () => {
            dyn_array.push(10);
            other_array.push(10, 20);

            expect(dyn_array.z_$equals(other_array)).to_be(false, 'size mismatch should result in inequality');
         });

         it('should not be equal if value differs', () => {
            dyn_array.push(10);
            other_array.push(11);

            expect(dyn_array.z_$equals(other_array)).to_be(false, 'value mismatch should result in inequality');
         });
      });
   });
}