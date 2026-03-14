'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/skeletons/dynamic-sparseset.ts
 */

import { describe, it, expect, before_each, spy_on } from '@eldritch-engine/test/index';

import type { IAllocator, IViewConstructor, Pointer, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';
import type { IGuerreroArray } from '@eldritch-engine/type-utils/guerrero/interfaces';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { NULLPTR, POINTER_SIZE, LITTLE_ENDIAN } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { DynamicArrayPrimitive } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/array/dynamic-array-primitive';
import { DynamicSparseSet } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/dynamic-sparseset';

import { PrimitiveView } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/fixed/fixed-primitive';

export class U32View extends PrimitiveView<number> {
   static override readonly z_$schema: SchemaLayout = {
      class_name: U32View.name,
      total_size: 4,
      alignment: 4,
      has_dynamic_data: false,
      properties: []
   };

   override get value(): number {
      return this.z_$view.getUint32(this.z_$byte_offset, LITTLE_ENDIAN);
   }

   override set value(v: number) {
      this.z_$view.setUint32(this.z_$byte_offset, v, LITTLE_ENDIAN);
   }
}

export class DynamicArrayOfU32 extends DynamicArrayPrimitive<U32View, number> implements IGuerreroArray<number> {
   constructor(
      buffer: ArrayBufferLike,
      byte_offset: number,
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
         U32View
      );
   }

   override get(index: number): number | undefined {
      return this.z_$get_element_view(index)?.value;
   };

   override set(index: number, value: number): boolean {
      if (index >= this.length) {
         this.length = index + 1;
      }

      const v = this.z_$get_element_view(index);

      if (v) {
         v.value = value;

         return true;
      }

      return false;
   }

   override push(...values: number[]): number {
      for (const v of values) {
         this.z_$push_new_slot().value = v;
      }

      return this.length;
   }
}

export interface DynamicArrayOfU32 {
   [index: number]: number | undefined;
}

export class TestSparseSet extends DynamicSparseSet {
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
         // @ts-expect-error - expects IView type
         DynamicArrayOfU32 as IViewConstructor<IGuerreroArray<number>>
      );
   }
}

export function make_test() {
   describe('runtime skeletons - DynamicSparseSet', () => {
      let allocator: IAllocator;
      let sparse_set: DynamicSparseSet;

      before_each(() => {
         const pool_buffer = new ArrayBuffer(1024 * 128);
         allocator = new TlsfAllocator(pool_buffer, 0, pool_buffer.byteLength);

         const view_container_buffer = new ArrayBuffer(4);
         sparse_set = new TestSparseSet(view_container_buffer, 0, allocator);
      });

      it('should initialize empty', () => {
         expect(sparse_set.size).to_be(0, 'initial sparseset size should be zero');
         expect(sparse_set.has(0)).to_be(false, 'inclusion check on empty set should return false');
      });

      it('should add a number', () => {
         expect(sparse_set.add(10)).to_be(true, 'add should return true for first-time addition');
         expect(sparse_set.size).to_be(1, 'size should be 1 after adding one element');
         expect(sparse_set.has(10)).to_be(true, 'newly added element should be present');
      });

      it('should not add a duplicate number', () => {
         expect(sparse_set.add(10)).to_be(true, 'sanity check: initial add');
         expect(sparse_set.add(10)).to_be(false, 'add should return false for duplicate addition');
         expect(sparse_set.size).to_be(1, 'size should not increase for duplicate addition');
      });

      it('should grow the sparse array when adding a large number', () => {
         expect(sparse_set.add(1000)).to_be(true, 'large number addition check');
         expect(sparse_set.size).to_be(1, 'size check for large value');
         expect(sparse_set.has(1000)).to_be(true, 'inclusion check for large value');
         expect(sparse_set.z_$sparse.length).to_be_greater_than_or_equal(1001, 'sparse array must grow to accommodate the value as an index');
      });

      it('should delete an number using swap-and-pop', () => {
         sparse_set.add(10);
         sparse_set.add(20);
         sparse_set.add(30);
         expect(sparse_set.size).to_be(3, 'sanity check: initial size 3');

         expect([...sparse_set]).to_equal([10, 20, 30], 'initial dense iterator content match');
         expect(sparse_set.z_$sparse.get(10)).to_be(0, 'sparse lookup for 10');
         expect(sparse_set.z_$sparse.get(20)).to_be(1, 'sparse lookup for 20');
         expect(sparse_set.z_$sparse.get(30)).to_be(2, 'sparse lookup for 30');

         const was_deleted = sparse_set.delete(20);
         expect(was_deleted).to_be(true, 'delete operation on existing member should return true');
         expect(sparse_set.size).to_be(2, 'size should decrease after successful delete');
         expect(sparse_set.has(20)).to_be(false, 'deleted member exclusion check');
         expect(sparse_set.has(10)).to_be(true, 'persistence check: sibling 10 should remain');
         expect(sparse_set.has(30)).to_be(true, 'persistence check: sibling 30 should remain');

         expect([...sparse_set]).to_equal([10, 30], 'iterator content after middle swap-and-pop');
         expect(sparse_set.z_$sparse.get(10)).to_be(0, 'sparse link for 10 preserved');
         expect(sparse_set.z_$sparse.get(30)).to_be(1, 'sparse link for 30 should update after being swapped to former middle index');
      });

      it('should correctly delete the last added number', () => {
         sparse_set.add(10);
         sparse_set.add(20);
         sparse_set.delete(20);
         expect(sparse_set.size).to_be(1, 'size should decrease after popping last element');
         expect(sparse_set.has(20)).to_be(false, 'popped member exclusion check');
         expect([...sparse_set]).to_equal([10], 'remaining data match after pop');
      });

      it('should return false when deleting a non-existent number', () => {
         sparse_set.add(10);
         expect(sparse_set.delete(99)).to_be(false, 'delete should return false for missing member');
         expect(sparse_set.size).to_be(1, 'size should not change after failed delete');
      });

      it('should be iterable and provide set-like iterators', () => {
         sparse_set.add(5);
         sparse_set.add(2);
         sparse_set.add(8);

         const elements = [...sparse_set];
         expect(elements.sort()).to_equal([2, 5, 8].sort(), 'Symbol.iterator content match');

         const values = [...sparse_set.values()].sort();
         expect(values).to_equal([2, 5, 8], 'values() iterator content match');

         const keys = [...sparse_set.keys()].sort();
         expect(keys).to_equal([2, 5, 8], 'keys() iterator content match');

         const entries = [...sparse_set.entries()].sort((a, b) => a[0] - b[0]);
         expect(entries).to_equal([[2, 2], [5, 5], [8, 8]], 'entries() iterator content match');
      });

      it('should clear all numbers', () => {
         sparse_set.add(1);
         sparse_set.add(2);
         sparse_set.clear();
         expect(sparse_set.size).to_be(0, 'size should be 0 after clear()');
         expect(sparse_set.has(1)).to_be(false, 'inclusion check after clear() should be false');
         expect([...sparse_set].length).to_be(0, 'iterator should be empty after clear()');
      });

      it('should copy from a native array', () => {
         const native_array = [11, 22, 33];
         sparse_set.z_$copy_from(native_array);
         expect(sparse_set.size).to_be(3, 'size should match source array length after copy');
         expect(sparse_set.has(22)).to_be(true, 'inclusion check for copied data failed');
         expect([...sparse_set].sort()).to_equal([11, 22, 33], 'content match for copied data failed');
      });

      it('should free all memory', () => {
         sparse_set.add(10);
         sparse_set.add(20);
         const free_spy = spy_on(allocator, 'free');
         sparse_set.free();

         expect(free_spy.mock.calls.length).to_be(5, 'expected 5 free calls: 1 control + 2 array control + 2 element buffers');
         free_spy.mock_restore();

         expect(sparse_set.size).to_be(0, 'size should reset after free()');
         expect(sparse_set.z_$control_block_ptr).to_be(NULLPTR, 'control pointer should be nullified');
      });

      describe('low-level pointer manipulation', () => {
         it('should allow swapping the data of two sets by swapping their control pointers', () => {
            const view_container = new ArrayBuffer(8);
            const set1 = new TestSparseSet(view_container, 0, allocator);
            const set2 = new TestSparseSet(view_container, POINTER_SIZE, allocator);

            set1.add(10);
            set1.add(20);
            set2.add(100);

            const ptr1 = set1.z_$control_block_ptr;
            const ptr2 = set2.z_$control_block_ptr;

            set1.z_$control_block_ptr = ptr2;
            set2.z_$control_block_ptr = ptr1;

            expect(set1.size).to_be(1, 'set1 size should update to match new data');
            expect(set2.size).to_be(2, 'set2 size should update to match new data');
            expect(set1.has(100)).to_be(true, 'set1 inclusion check for swapped data');
            expect(set2.has(10)).to_be(true, 'set2 inclusion check for swapped data');
            expect(set1.has(10)).to_be(false, 'set1 should no longer have original data');

            set1.free();
            set2.free();
         });

         it('should correctly invalidate cached array views after pointer set', () => {
            const view_container = new ArrayBuffer(8);
            const set1 = new TestSparseSet(view_container, 0, allocator);
            const set2 = new TestSparseSet(view_container, POINTER_SIZE, allocator);

            set1.add(5);
            const dense_view_before = set1.z_$dense;
            expect(dense_view_before.length).to_be(1, 'cached view sanity: length before');

            set2.add(99);
            const ptr2 = set2.z_$control_block_ptr;

            set1.z_$control_block_ptr = ptr2;
            expect(set1.size).to_be(1, 'size should update after direct control block ptr change');
            expect(set1.z_$dense.get(0)).to_be(99, 'cached array view should re-initialize and point to new data');

            set2.free();
         });
      });

      describe('deep equality and hashing', () => {
         let other_set: TestSparseSet;

         before_each(() => {
            const other_buf = new ArrayBuffer(POINTER_SIZE);
            other_set = new TestSparseSet(other_buf, 0, allocator);
         });

         it('should be equal if sets contain same integers', () => {
            sparse_set.add(10);
            sparse_set.add(20);

            other_set.add(10);
            other_set.add(20);

            expect(sparse_set.z_$equals(other_set)).to_be(true, 'sparsesets with identical values should be equal');
            expect(sparse_set.z_$hash()).to_be(other_set.z_$hash(), 'hashes for identical sparsesets should match');
         });

         it('hashing should be order independent', () => {
            sparse_set.add(10);
            sparse_set.add(20);

            other_set.add(20);
            other_set.add(10);

            expect(sparse_set.z_$equals(other_set)).to_be(true, 'sparseset equality should be insertion-order independent');
            expect(sparse_set.z_$hash()).to_be(other_set.z_$hash(), 'sparseset hashing should be insertion-order independent');
         });

         it('should not be equal if size differs', () => {
            sparse_set.add(10);
            other_set.add(10);
            other_set.add(30);

            expect(sparse_set.z_$equals(other_set)).to_be(false, 'sparsesets with different sizes should not be equal');
         });

         it('should not be equal if values differ', () => {
            sparse_set.add(10);
            other_set.add(30);

            expect(sparse_set.z_$equals(other_set)).to_be(false, 'sparsesets with different values should not be equal');
         });
      });
   });
}