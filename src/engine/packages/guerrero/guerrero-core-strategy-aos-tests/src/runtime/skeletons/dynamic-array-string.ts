'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/skeletons/dynamic-array-string.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import type { IAllocator, Pointer } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { NULLPTR, POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { DynamicArrayString } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/array/dynamic-array-string';

export function make_test() {
   describe('runtime skeletons - DynamicArrayString', () => {
      const ALLOCATOR_POOL_SIZE = 1024 * 16;
      const VIEW_CONTAINER_BUFFER_SIZE = 256;

      let allocator: IAllocator;
      let view_container_buffer: ArrayBuffer;

      before_each(() => {
         const allocator_pool_buffer = new ArrayBuffer(ALLOCATOR_POOL_SIZE);

         allocator = new TlsfAllocator(allocator_pool_buffer, 0, ALLOCATOR_POOL_SIZE);
         view_container_buffer = new ArrayBuffer(VIEW_CONTAINER_BUFFER_SIZE);
      });

      after_each(() => { });

      function create_string_view(offset: Pointer): DynamicArrayString {
         if (offset + DynamicArrayString.z_$schema.total_size > view_container_buffer.byteLength) {
            throw new Error('view container buffer too small for DynamicString at given offset');
         }

         return new DynamicArrayString(
            view_container_buffer,
            offset,
            allocator,
            //
            undefined,
            undefined,
            //
            false
         );
      }

      it('should initialize as an empty array', () => {
         const dyn_array_string = create_string_view(0);
         expect(dyn_array_string.length).to_be(0, 'initial length should be zero');
         expect(dyn_array_string.get(0)).to_be_undefined('index access on empty array should be undefined');
         expect(dyn_array_string.z_$control_block_ptr).to_be(NULLPTR, 'control block pointer should be null initially');
      });

      it('should push strings and update length', () => {
         const dyn_array_string = create_string_view(0);
         dyn_array_string.push('hello');
         expect(dyn_array_string.length).to_be(1, 'length should be 1 after first push');
         expect(dyn_array_string.get(0)).to_be('hello', 'index 0 should match pushed string');

         dyn_array_string.push('world');
         expect(dyn_array_string.length).to_be(2, 'length should be 2 after second push');
         expect(dyn_array_string.get(0)).to_be('hello', 'index 0 should persist after second push');
         expect(dyn_array_string.get(1)).to_be('world', 'index 1 should match second pushed string');

         expect(dyn_array_string.z_$control_block_ptr).not.to_be(NULLPTR, 'control block should be allocated on heap');
      });

      it('should get and set values using index access', () => {
         const dyn_array_string = create_string_view(0);
         dyn_array_string.push('a');
         dyn_array_string.push('b');
         dyn_array_string.push('c');

         expect(dyn_array_string.get(1)).to_be('b', 'initial index access check');

         dyn_array_string.set(1, 'B');
         expect(dyn_array_string.get(1)).to_be('B', 'index access should reflect updated string');
         expect(dyn_array_string.length).to_be(3, 'length should be preserved after update');

         const success = dyn_array_string.set(1, 'beta');
         expect(success).to_be(true, 'set method should return true for valid index');
         expect(dyn_array_string.get(1)).to_be('beta', 'value should update via set method');

         const oob_index = 99;
         const growth_success = dyn_array_string.set(oob_index, 'out of bounds');
         expect(growth_success).to_be(true, 'set method should return true for obb index (auto-growth enabled)');
         expect(dyn_array_string.length).to_be(oob_index + 1, 'length should be updated after obb set');
         expect(dyn_array_string.get(oob_index)).to_be('out of bounds', 'value at obb index should be retrievable');
      });

      it('should pop the last string and return it, updating length', () => {
         const dyn_array_string = create_string_view(0);
         dyn_array_string.push('one');
         dyn_array_string.push('two');
         dyn_array_string.push('three');

         expect(dyn_array_string.pop()).to_be('three', 'pop should return the last element');
         expect(dyn_array_string.length).to_be(2, 'length should decrease after pop');
         expect(dyn_array_string.get(2)).to_be_undefined('popped index should be inaccessible');

         expect(dyn_array_string.pop()).to_be('two', 'second pop check');
         expect(dyn_array_string.length).to_be(1, 'length should decrease again');

         expect(dyn_array_string.pop()).to_be('one', 'third pop check');
         expect(dyn_array_string.length).to_be(0, 'length should be 0 after all pops');

         expect(dyn_array_string.pop()).to_be_undefined('pop on empty array should return undefined');
         expect(dyn_array_string.length).to_be(0, 'empty pop should not affect length');
      });

      it('should be iterable using for...of and spread syntax', () => {
         const dyn_array_string = create_string_view(0);
         const values = ['x', 'y', 'z'];

         for (const v of values) {
            dyn_array_string.push(v);
         }

         const collected_values: string[] = [];

         for (const item of dyn_array_string) {
            collected_values.push(item);
         }

         expect(collected_values).to_equal(values, 'for...of loop should yield elements in order');

         const spread_values = [...dyn_array_string];
         expect(spread_values).to_equal(values, 'spread operator should match native array content');
      });

      describe('indexOf and includes', () => {
         let dyn_array_string: DynamicArrayString;

         before_each(() => {
            dyn_array_string = create_string_view(0);
            dyn_array_string.push('apple', 'banana', 'cherry', 'banana');
         });

         it('should find the first index of a string', () => {
            expect(dyn_array_string.indexOf('banana')).to_be(1, 'should find the first occurrence index');
         });

         it('should return -1 if the string is not found', () => {
            expect(dyn_array_string.indexOf('grape')).to_be(-1, 'should return -1 for missing string');
         });

         it('should respect the fromIndex parameter', () => {
            expect(dyn_array_string.indexOf('banana', 2)).to_be(3, 'should find later occurrences when starting from offset');
         });

         it('should return true from includes() if the string exists', () => {
            expect(dyn_array_string.includes('cherry')).to_be(true, 'includes should return true for existing string');
         });

         it('should return false from includes() if the string does not exist', () => {
            expect(dyn_array_string.includes('grape')).to_be(false, 'includes should return false for missing string');
         });
      });

      describe('splice', () => {
         it('should remove strings and free their memory in the array', () => {
            const dyn_array_string = create_string_view(0);
            dyn_array_string.push('A', 'B', 'C');

            const ptr_b = dyn_array_string.z_$get_element_view(1)!.z_$control_block_ptr;

            const removed = dyn_array_string.splice(1, 1);

            expect(removed).to_equal(['B']);
            expect([...dyn_array_string]).to_equal(['A', 'C']);

            /// #if IS_SAFETY_ENABLED
            expect(allocator.is_valid_memory_range(ptr_b, 1)).to_be(false, 'removed string memory should be invalid');
            /// #endif
         });

         it('should insert strings', () => {
            const dyn_array_string = create_string_view(0);
            dyn_array_string.push('A', 'C');
            dyn_array_string.splice(1, 0, 'B');

            expect([...dyn_array_string]).to_equal(['A', 'B', 'C']);
         });

         it('should replace strings', () => {
            const dyn_array_string = create_string_view(0);
            dyn_array_string.push('A', 'B', 'C');
            const removed = dyn_array_string.splice(1, 1, 'Replacement');

            expect(removed).to_equal(['B']);
            expect([...dyn_array_string]).to_equal(['A', 'Replacement', 'C']);
         });
      });

      it('should handle growing beyond initial capacity', () => {
         const dyn_array_string = create_string_view(0);
         const num_items = 10;

         for (let i = 0; i < num_items; i++) {
            dyn_array_string.push(`item_${i}`);
         }

         expect(dyn_array_string.length).to_be(num_items, 'final length should be correct after multiple resizes');

         for (let i = 0; i < num_items; i++) {
            expect(dyn_array_string.get(i)).to_be(`item_${i}`, `content match failed at index ${i}`);
         }
      });

      it('should handle empty strings correctly', () => {
         const dyn_array_string = create_string_view(0);
         dyn_array_string.push('');
         dyn_array_string.push('not-empty');

         expect(dyn_array_string.length).to_be(2, 'length check with empty string');
         expect(dyn_array_string.get(0)).to_be('', 'index 0 should hold an empty string');
         expect(dyn_array_string.get(1)).to_be('not-empty', 'index 1 data integrity check');

         dyn_array_string.set(0, 'was-empty');
         dyn_array_string.set(1, '');

         expect(dyn_array_string.get(0)).to_be('was-empty', 'index 0 update check');
         expect(dyn_array_string.get(1)).to_be('', 'index 1 update to empty check');
      });

      it('multiple instances should not interfere with each other', () => {
         const arr1_offset = 0;
         const arr2_offset = POINTER_SIZE;

         const arr1 = new DynamicArrayString(
            view_container_buffer,
            arr1_offset,
            allocator,
            //
            undefined,
            undefined,
            //
            false
         );

         const arr2 = new DynamicArrayString(
            view_container_buffer,
            arr2_offset,
            allocator,
            //
            undefined,
            undefined,
            //
            false
         );

         arr1.push('one');
         arr1.push('two');

         arr2.push('alpha');
         arr2.push('beta');
         arr2.push('gamma');

         expect(arr1.length).to_be(2, 'arr1 length should be independent');
         expect(arr2.length).to_be(3, 'arr2 length should be independent');
         expect([...arr1]).to_equal(['one', 'two'], 'arr1 content check');
         expect([...arr2]).to_equal(['alpha', 'beta', 'gamma'], 'arr2 content check');

         arr1.pop();
         expect(arr1.length).to_be(1, 'arr1 length change after pop');
         expect(arr2.length).to_be(3, 'arr2 length persistence after sister pop');
         expect(arr1.get(0)).to_be('one', 'arr1 data persistence');

         arr2.free();
         expect(arr2.length).to_be(0, 'arr2 length should be 0 after free');
         expect(arr1.length).to_be(1, 'arr1 length persistence after sister free');
         expect(arr1.get(0)).to_be('one', 'arr1 data persistence after sister free');
      });

      describe('low-level pointer manipulation', () => {
         it('should allow swapping the data of two arrays by swapping their control pointers', () => {
            const arr1 = new DynamicArrayString(
               view_container_buffer,
               0,
               allocator,
               //
               undefined,
               undefined,
               //
               false
            );

            const arr2 = new DynamicArrayString(
               view_container_buffer,
               POINTER_SIZE,
               allocator,
               //
               undefined,
               undefined,
               //
               false
            );

            arr1.push('a', 'b');
            arr2.push('x', 'y', 'z');

            expect(arr1.length).to_be(2, 'sanity check: arr1 length');
            expect([...arr1]).to_equal(['a', 'b'], 'sanity check: arr1 content');
            expect(arr2.length).to_be(3, 'sanity check: arr2 length');
            expect([...arr2]).to_equal(['x', 'y', 'z'], 'sanity check: arr2 content');

            const ptr1 = arr1.z_$control_block_ptr;
            const ptr2 = arr2.z_$control_block_ptr;

            arr1.z_$control_block_ptr = ptr2;
            arr2.z_$control_block_ptr = ptr1;

            expect(arr1.length).to_be(3, 'arr1 length should update to 3 after ptr swap');
            expect([...arr1]).to_equal(['x', 'y', 'z'], 'arr1 content should update to arr2 data');
            expect(arr2.length).to_be(2, 'arr2 length should update to 2 after ptr swap');
            expect([...arr2]).to_equal(['a', 'b'], 'arr2 content should update to arr1 data');

            arr1.free();
            arr2.free();
         });

         it('should point to nothing after its pointer is set to null', () => {
            const dyn_array_string = create_string_view(0);
            dyn_array_string.push('hello');
            expect(dyn_array_string.length).to_be(1, 'sanity check: length 1 before null set');

            dyn_array_string.z_$control_block_ptr = NULLPTR;
            expect(dyn_array_string.length).to_be(0, 'length should be 0 after nullifying control pointer');
            expect(dyn_array_string.get(0)).to_be_undefined('index access should return undefined after nullifying pointer');
         });
      });

      describe('deep equality and hashing', () => {
         let other_array: DynamicArrayString;

         before_each(() => {
            other_array = create_string_view(POINTER_SIZE);
         });

         it('should be equal if contents and order match', () => {
            const arr1 = create_string_view(0);
            arr1.push('a', 'b');
            other_array.push('a', 'b');

            expect(arr1.z_$equals(other_array)).to_be(true, 'string arrays with same strings in order should be equal');
            expect(arr1.z_$hash()).to_be(other_array.z_$hash(), 'hashes for identical string arrays should match');
         });

         it('should not be equal if order differs', () => {
            const arr1 = create_string_view(0);
            arr1.push('a', 'b');
            other_array.push('b', 'a');

            expect(arr1.z_$equals(other_array)).to_be(false, 'string order mismatch should result in inequality');
         });
      });
   });
}