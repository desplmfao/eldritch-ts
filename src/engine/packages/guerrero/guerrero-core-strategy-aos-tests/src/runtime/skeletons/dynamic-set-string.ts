'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/skeletons/dynamic-set-string.ts
 */

import { describe, it, expect, before_each, spy_on } from '@eldritch-engine/test/index';

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { NULLPTR, POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { DynamicSetString } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/set/dynamic-set-string';

export function make_test() {
   describe('runtime skeletons - DynamicSetString', () => {
      const ALLOCATOR_POOL_SIZE = 1024 * 64;
      const VIEW_CONTAINER_BUFFER_SIZE = 256;

      let allocator: IAllocator;
      let view_container_buffer: ArrayBuffer;
      let dyn_set: DynamicSetString;

      before_each(() => {
         const allocator_pool_buffer = new ArrayBuffer(ALLOCATOR_POOL_SIZE);

         allocator = new TlsfAllocator(allocator_pool_buffer, 0, ALLOCATOR_POOL_SIZE);
         view_container_buffer = new ArrayBuffer(VIEW_CONTAINER_BUFFER_SIZE);

         dyn_set = new DynamicSetString(
            view_container_buffer,
            0,
            allocator,
            //
            undefined,
            undefined,
            //
            false
         );
      });

      it('should initialize with size 0', () => {
         expect(dyn_set.size).to_be(0, 'initial string set size should be zero');
      });

      it('should add string values and update size', () => {
         dyn_set.add('hello');
         expect(dyn_set.size).to_be(1, 'size should be 1 after first string addition');
         expect(dyn_set.has('hello')).to_be(true, 'inclusion check for "hello" failed');

         dyn_set.add('world');
         expect(dyn_set.size).to_be(2, 'size should be 2 after second string addition');
         expect(dyn_set.has('world')).to_be(true, 'inclusion check for "world" failed');
      });

      it('should not add a duplicate value', () => {
         dyn_set.add('test');
         dyn_set.add('test');
         expect(dyn_set.size).to_be(1, 'string set should filter duplicate strings');
      });

      it('should return false for a non-existent value', () => {
         expect(dyn_set.has('nonexistent')).to_be(false, 'missing key lookup should return false');
      });

      it('should delete a value', () => {
         dyn_set.add('to_delete');
         expect(dyn_set.has('to_delete')).to_be(true, 'sanity check: string exists before delete');

         const was_deleted = dyn_set.delete('to_delete');
         expect(was_deleted).to_be(true, 'delete operation on existing string should return true');
         expect(dyn_set.has('to_delete')).to_be(false, 'exclusion check after successful delete failed');
         expect(dyn_set.size).to_be(0, 'size should update correctly after delete');
      });

      it('should return false when deleting a non-existent value', () => {
         const was_deleted = dyn_set.delete('not_present');
         expect(was_deleted).to_be(false, 'delete operation on missing string should return false');
      });

      it('should iterate over values, keys, and entries', () => {
         dyn_set.add('a').add('b').add('c');

         const values = [...dyn_set.values()];
         expect(values).to_contain('a', 'values iterator should include "a"');
         expect(values).to_contain('b', 'values iterator should include "b"');
         expect(values).to_contain('c', 'values iterator should include "c"');
         expect(values.length).to_be(3, 'iterator should yield all 3 strings');

         const keys = [...dyn_set.keys()];
         expect(keys).to_equal(values, 'keys iterator should yield same results as values');

         const entries = [...dyn_set.entries()];
         expect(entries).to_contain_equal(['a', 'a'], 'entry for "a" should be ["a", "a"]');
         expect(entries).to_contain_equal(['b', 'b'], 'entry for "b" should be ["b", "b"]');
         expect(entries).to_contain_equal(['c', 'c'], 'entry for "c" should be ["c", "c"]');
         expect(entries.length).to_be(3, 'entries iterator should yield all pairs');

         const spread_values = [...dyn_set];
         expect(spread_values.sort()).to_equal(values.sort(), 'spread iterator should match values iterator');
      });

      it('should clear all entries', () => {
         dyn_set.add('a').add('b');
         dyn_set.clear();

         expect(dyn_set.size).to_be(0, 'size should be 0 after clear()');
         expect(dyn_set.has('a')).to_be(false, 'cleared string element should not be present');
      });

      it('should copy from a native Set<string>', () => {
         const native_set = new Set(['x', 'y', 'z']);
         dyn_set.z_$copy_from(native_set);

         expect(dyn_set.size).to_be(3, 'size should match native source after copy');
         expect(dyn_set.has('x')).to_be(true, 'copied item "x" should exist in set');
         expect(dyn_set.has('y')).to_be(true, 'copied item "y" should exist in set');
         expect(dyn_set.has('z')).to_be(true, 'copied item "z" should exist in set');
      });

      it('should copy from another DynamicSetString', () => {
         const source_set = new DynamicSetString(
            new ArrayBuffer(4),
            0,
            allocator,
            //
            undefined,
            undefined,
            //
            false
         );

         source_set.add('source1').add('source2');

         dyn_set.z_$copy_from(source_set);
         expect(dyn_set.size).to_be(2, 'size should match source set view after copy');
         expect(dyn_set.has('source1')).to_be(true, 'presence check for copied set view data');

         source_set.add('source3');
         expect(dyn_set.size).to_be(2, 'persistence check: destination set should be independent of source after copy');
         expect(dyn_set.has('source3')).to_be(false, 'persistence check: source addition should not reflect in destination');

         source_set.free();
      });

      it('should handle many items, causing rehashing', () => {
         const count = 50;

         for (let i = 0; i < count; i++) {
            dyn_set.add(`item_${i}`);
         }

         expect(dyn_set.size).to_be(count, 'size should reach 50 after rehash cycle');

         for (let i = 0; i < count; i++) {
            expect(dyn_set.has(`item_${i}`)).to_be(true, `lookup failed for item_${i} after rehash`);
         }

         expect(dyn_set.has('item_50')).to_be(false, 'missing key lookup after rehash should still be false');
      });

      it('should free all memory', () => {
         dyn_set.add('a').add('b').add('c');
         const control_ptr_before = dyn_set.z_$control_block_ptr;
         expect(control_ptr_before).not.to_be(NULLPTR, 'sanity check: control pointer should be valid');

         const free_spy = spy_on(allocator, 'free');
         dyn_set.free();
         expect(dyn_set.size).to_be(0, 'size should be reset after free()');
         const control_ptr_after = dyn_set.z_$control_block_ptr;
         expect(control_ptr_after).to_be(NULLPTR, 'control pointer should be nullified after free()');

         expect(free_spy.mock.calls.length).to_be(4, 'expected exactly 4 free calls for 3 strings + 1 table');
         free_spy.mock_restore();

         const test_alloc = allocator.allocate(100);
         expect(test_alloc).not.to_be(NULLPTR, 'allocator should remain operational after string set destruction');
      });

      describe('low-level pointer manipulation', () => {
         it('should allow swapping the data of two sets by swapping their control pointers', () => {
            const set1 = new DynamicSetString(
               view_container_buffer,
               0,
               allocator,
               //
               undefined,
               undefined,
               //
               false
            );

            const set2 = new DynamicSetString(
               view_container_buffer,
               POINTER_SIZE,
               allocator,
               //
               undefined,
               undefined,
               //
               false
            );

            set1.add('a').add('b');
            set2.add('x');

            expect(set1.size).to_be(2, 'set1 sanity: initial size');
            expect(set2.size).to_be(1, 'set2 sanity: initial size');

            const ptr1 = set1.z_$control_block_ptr;
            const ptr2 = set2.z_$control_block_ptr;

            set1.z_$control_block_ptr = ptr2;
            set2.z_$control_block_ptr = ptr1;

            expect(set1.size).to_be(1, 'set1 size should update after pointer swap');
            expect(set2.size).to_be(2, 'set2 size should update after pointer swap');
            expect(set1.has('x')).to_be(true, 'set1 should now contain set2 data');
            expect(set2.has('a')).to_be(true, 'set2 should now contain set1 data');
            expect(set1.has('a')).to_be(false, 'set1 should no longer contain its original data');

            set1.free();
            set2.free();
         });
      });

      describe('deep equality and hashing', () => {
         let other_set: DynamicSetString;

         before_each(() => {
            const other_buf = new ArrayBuffer(256);

            other_set = new DynamicSetString(
               other_buf,
               0,
               allocator,
               //
               undefined,
               undefined,
               //
               false
            );
         });

         it('should be equal if contents are identical', () => {
            dyn_set.add('a');
            dyn_set.add('b');

            other_set.add('a');
            other_set.add('b');

            expect(dyn_set.z_$equals(other_set)).to_be(true, 'sets with same strings should be equal');
            expect(dyn_set.z_$hash()).to_be(other_set.z_$hash(), 'hashes for identical string sets should match');
         });

         it('hashing should be order independent', () => {
            dyn_set.add('a');
            dyn_set.add('b');

            other_set.add('b');
            other_set.add('a');

            expect(dyn_set.z_$equals(other_set)).to_be(true, 'string set equality should be insertion-order independent');
            expect(dyn_set.z_$hash()).to_be(other_set.z_$hash(), 'string set hashing should be insertion-order independent');
         });

         it('should not be equal if size differs', () => {
            dyn_set.add('a');
            other_set.add('a');
            other_set.add('b');

            expect(dyn_set.z_$equals(other_set)).to_be(false, 'size difference should result in inequality');
         });

         it('should not be equal if values differ', () => {
            dyn_set.add('a');
            other_set.add('c');

            expect(dyn_set.z_$equals(other_set)).to_be(false, 'different strings should result in inequality');
         });
      });
   });
}