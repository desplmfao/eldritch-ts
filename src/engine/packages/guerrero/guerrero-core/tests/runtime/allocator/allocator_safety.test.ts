'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/tests/runtime/allocator/allocator_safety.test.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@self/runtime/allocator/allocator';
import { NULLPTR, POINTER_SIZE } from '@self/runtime/allocator/constants';

/// #if IS_SAFETY_ENABLED
describe('TlsfAllocator - safety', () => {
   const POOL_SIZE = 16384;

   let allocator: IAllocator;
   let buffer: ArrayBuffer;

   before_each(() => {
      buffer = new ArrayBuffer(POOL_SIZE);
      allocator = new TlsfAllocator(buffer);
   });

   it('should stomp freed memory with 0xCC pattern', () => {
      const alloc_size = 32;
      const ptr = allocator.allocate(alloc_size);

      expect(ptr).not.to_be(NULLPTR, 'allocation should succeed');
      const payload_size = allocator.get_allocation_size(ptr);
      expect(payload_size).to_be_greater_than_or_equal(alloc_size, 'actual payload size vs requested');

      const view_before_free = new Uint8Array(buffer, ptr, payload_size);
      view_before_free.fill(0xFF);

      for (let i = 0; i < payload_size; i++) {
         expect(view_before_free[i]).to_be(255, 'buffer filled with 0xFF');
      }

      const was_freed = allocator.free(ptr);
      expect(was_freed).to_be(true, 'free should return true');

      const view_after_free = new Uint8Array(buffer, ptr, payload_size);

      const FREE_LIST_POINTERS_SIZE = POINTER_SIZE + POINTER_SIZE;

      for (let i = 0; i < FREE_LIST_POINTERS_SIZE; i++) {
         expect(view_after_free[i]).to_be(255, `bytes ${i}: free list pointers should not be stomped (they are part of the free block overhead)`);
      }

      for (let i = FREE_LIST_POINTERS_SIZE; i < payload_size; i++) {
         expect(view_after_free[i]).to_be(204, `bytes ${i}: should be stomped with 0xCC (204)`);
      }
   });

   describe('is_valid_memory_range', () => {
      it('should return true for a valid allocation and exact size', () => {
         const ptr = allocator.allocate(32);
         const size = allocator.get_allocation_size(ptr);

         expect(allocator.is_valid_memory_range(ptr, size)).to_be(true, 'exact range check');
      });

      it('should return true for a valid allocation and smaller size', () => {
         const ptr = allocator.allocate(32);
         const size = allocator.get_allocation_size(ptr);

         expect(allocator.is_valid_memory_range(ptr, size - 1)).to_be(true, 'smaller range check');
         expect(allocator.is_valid_memory_range(ptr, 1)).to_be(true, 'single byte check');
      });

      it('should return true for a valid allocation of zero size', () => {
         const ptr = allocator.allocate(32);

         expect(allocator.is_valid_memory_range(ptr, 0)).to_be(true, 'zero size access check');
      });

      it('should return false for a valid allocation but off-by-one size (overflow)', () => {
         const ptr = allocator.allocate(32);
         const size = allocator.get_allocation_size(ptr);

         expect(allocator.is_valid_memory_range(ptr, size + 1)).to_be(false, 'overflow check (+1)');
      });

      it('should return false for a valid allocation but overflowing size', () => {
         const ptr = allocator.allocate(32);
         const size = allocator.get_allocation_size(ptr);

         expect(allocator.is_valid_memory_range(ptr, size + 100)).to_be(false, 'large overflow check');
      });

      it('should return false for a pointer that has been freed (use-after-free)', () => {
         const ptr = allocator.allocate(32);
         const size = allocator.get_allocation_size(ptr);

         allocator.free(ptr);

         expect(allocator.is_valid_memory_range(ptr, size)).to_be(false, 'use-after-free check (full size)');
         expect(allocator.is_valid_memory_range(ptr, 1)).to_be(false, 'use-after-free check (single byte)');
      });

      it('should return true for a null pointer with size 0', () => {
         expect(allocator.is_valid_memory_range(NULLPTR, 0)).to_be(true, 'null pointer with zero size check');
      });

      it('should return false for a null pointer with non-zero size', () => {
         expect(allocator.is_valid_memory_range(NULLPTR, 1)).to_be(false, 'null pointer with size 1 check');
      });

      it('should return false for a pointer outside the managed region (too high)', () => {
         expect(allocator.is_valid_memory_range(POOL_SIZE + 100, 10)).to_be(false, 'oob high check');
      });

      it('should return false for a pointer outside the managed region (too low/negative)', () => {
         expect(allocator.is_valid_memory_range(-10, 10)).to_be(false, 'oob low/negative check');
      });

      it('should return false for a pointer inside the region but not a valid user ptr', () => {
         const ptr = allocator.allocate(32);

         expect(allocator.is_valid_memory_range(ptr - 1, 1)).to_be(false, 'interior invalid pointer check (minus 1)');
         expect(allocator.is_valid_memory_range(ptr + 1, 16)).to_be(false, 'interior invalid pointer check (plus 1)');
      });
   });
});
/// #endif