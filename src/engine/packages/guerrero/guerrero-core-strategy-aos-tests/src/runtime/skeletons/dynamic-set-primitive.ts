'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/skeletons/dynamic-set-primitive.ts
 */

import { describe, it, expect, before_each, spy_on } from '@eldritch-engine/test/index';

import type { IAllocator, Pointer, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';
import type { IMemoryViews } from '@eldritch-engine/type-utils/guerrero/views';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { POINTER_SIZE, NULLPTR } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { DynamicSetPrimitive } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/set/dynamic-set-primitive';
import { PrimitiveView } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/fixed/fixed-primitive';

export class MockU32SetKeyView extends PrimitiveView<number> {
   static override readonly z_$schema: SchemaLayout = {
      class_name: MockU32SetKeyView.name,
      total_size: 4,
      alignment: 4,
      has_dynamic_data: false,
      properties: []
   };

   override get value(): number {
      return this.z_$views.u32[this.z_$byte_offset >> 2]!;
   }

   override set value(v: number) {
      this.z_$views.u32[this.z_$byte_offset >> 2] = v;
   }
}

export class MockDynamicSetU32 extends DynamicSetPrimitive<number, MockU32SetKeyView> {
   static override readonly z_$schema: SchemaLayout = {
      class_name: MockDynamicSetU32.name,
      total_size: POINTER_SIZE,
      alignment: POINTER_SIZE,
      has_dynamic_data: true,
      properties: []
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
         undefined,
         undefined,
         //
         false,
         //
         MockU32SetKeyView
      );
   }

   get z_$key_size(): number {
      return 4;
   }

   get z_$key_alignment(): number {
      return 4;
   }

   z_$read_key = (views: IMemoryViews, o: Pointer): number => views.u32[o >> 2]!;
   z_$write_key = (views: IMemoryViews, o: Pointer, v: number) => views.u32[o >> 2] = v;

   z_$hash_key(key: number): number {
      return key | 0;
   }
}

export function make_test() {
   describe('runtime skeletons - DynamicSetPrimitive', () => {
      let allocator: IAllocator;
      let dyn_set: MockDynamicSetU32;

      before_each(() => {
         const pool_buffer = new ArrayBuffer(1024 * 64);
         allocator = new TlsfAllocator(pool_buffer, 0, pool_buffer.byteLength);

         const view_container_buffer = new ArrayBuffer(4);
         dyn_set = new MockDynamicSetU32(view_container_buffer, 0, allocator);
      });

      it('should initialize empty', () => {
         expect(dyn_set.size).to_be(0, 'initial set size should be 0');
      });

      it('should add primitive values', () => {
         dyn_set.add(100);
         dyn_set.add(200);
         expect(dyn_set.size).to_be(2, 'size should reflect number of additions');
         expect(dyn_set.has(100)).to_be(true, 'inclusion check for 100 failed');
         expect(dyn_set.has(200)).to_be(true, 'inclusion check for 200 failed');
      });

      it('should not add duplicates', () => {
         dyn_set.add(55);
         dyn_set.add(55);
         expect(dyn_set.size).to_be(1, 'size should not increase when adding a duplicate value');
      });

      it('should delete values', () => {
         dyn_set.add(1).add(2).add(3);
         expect(dyn_set.delete(2)).to_be(true, 'delete operation on existing value should return true');
         expect(dyn_set.size).to_be(2, 'size should decrease after successful delete');
         expect(dyn_set.has(2)).to_be(false, 'exclusion check for deleted value failed');
         expect(dyn_set.has(1)).to_be(true, 'sibling element 1 should remain in set');
         expect(dyn_set.has(3)).to_be(true, 'sibling element 3 should remain in set');
      });

      it('should be iterable', () => {
         const values = [10, 20, 30];

         for (const v of values) {
            dyn_set.add(v);
         }

         const collected = [...dyn_set].sort((a, b) => a - b);
         expect(collected).to_equal(values, 'iterator should yield all primitive values correctly');
      });

      it('should clear all values without hitting the allocator', () => {
         dyn_set.add(1).add(2);

         const free_spy = spy_on(allocator, 'free');
         dyn_set.clear();

         expect(dyn_set.size).to_be(0, 'size should be 0 after clear()');
         expect(dyn_set.has(1)).to_be(false, 'cleared element should no longer be present');

         expect(free_spy.mock.calls.length).to_be(0, 'no free calls expected for monolithic primitive entries');
         free_spy.mock_restore();
      });

      it('should copy from a native Set', () => {
         const native_set = new Set([11, 22, 33]);
         dyn_set.z_$copy_from(native_set);
         expect(dyn_set.size).to_be(3, 'size should match source Set after z_$copy_from');
         expect(dyn_set.has(22)).to_be(true, 'presence check for copied native element');
      });

      it('should trigger rehashing correctly', () => {
         for (let i = 0; i < 50; i++) {
            dyn_set.add(i * 10);
         }

         expect(dyn_set.size).to_be(50, 'size should be 50 after rehash-inducing additions');
         expect(dyn_set.has(330)).to_be(true, 'data integrity check after rehash lookup');
      });

      it('should free all memory efficiently', () => {
         for (let i = 0; i < 10; i++) {
            dyn_set.add(i);
         }

         const control_ptr = dyn_set.z_$control_block_ptr;
         expect(control_ptr).not.to_be(NULLPTR, 'sanity check: control block ptr should be set');

         const free_spy = spy_on(allocator, 'free');
         dyn_set.free();

         expect(free_spy.mock.calls.length).to_be(1, 'expected exactly 1 free call for the table block');
         free_spy.mock_restore();

         expect(dyn_set.size).to_be(0, 'size should be reset after full free()');
         expect(dyn_set.z_$control_block_ptr).to_be(NULLPTR, 'control pointer should be nullified after free()');
      });

      it('should handle zero value correctly', () => {
         dyn_set.add(0);
         expect(dyn_set.has(0)).to_be(true, 'primitive zero should be a valid set member');
         expect(dyn_set.size).to_be(1, 'size should correctly count zero as a member');
         dyn_set.delete(0);
         expect(dyn_set.has(0)).to_be(false, 'exclusion check after zero deleted');
         expect(dyn_set.size).to_be(0, 'size should correctly update after zero deleted');
      });

      describe('deep equality and hashing', () => {
         let other_set: MockDynamicSetU32;

         before_each(() => {
            const other_buf = new ArrayBuffer(4);
            other_set = new MockDynamicSetU32(other_buf, 0, allocator);
         });

         it('should be equal if contents are identical', () => {
            dyn_set.add(1);
            dyn_set.add(2);

            other_set.add(1);
            other_set.add(2);

            expect(dyn_set.z_$equals(other_set)).to_be(true, 'primitive sets with identical values should be equal');
            expect(dyn_set.z_$hash()).to_be(other_set.z_$hash(), 'hashes for primitive sets with identical values should match');
         });

         it('hashing should be order independent', () => {
            dyn_set.add(1);
            dyn_set.add(2);

            other_set.add(2);
            other_set.add(1);

            expect(dyn_set.z_$equals(other_set)).to_be(true, 'primitive sets should be equal regardless of insertion order');
            expect(dyn_set.z_$hash()).to_be(other_set.z_$hash(), 'hashes should be identical regardless of insertion order');
         });

         it('should not be equal if size differs', () => {
            dyn_set.add(1);
            other_set.add(1);
            other_set.add(2);

            expect(dyn_set.z_$equals(other_set)).to_be(false, 'size mismatch should cause inequality');
         });

         it('should not be equal if values differ', () => {
            dyn_set.add(1);
            other_set.add(2);

            expect(dyn_set.z_$equals(other_set)).to_be(false, 'value mismatch should cause inequality');
         });
      });
   });
}