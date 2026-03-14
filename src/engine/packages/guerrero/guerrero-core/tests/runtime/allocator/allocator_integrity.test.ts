'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/tests/runtime/allocator/allocator_integrity.test.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { Pointer } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@self/runtime/allocator/allocator';
import { NULLPTR, MINIMAL_BLOCK_HEADER_SIZE } from '@self/runtime/allocator/constants';
import { block_header_from_user_ptr, block_is_prev_free } from '@self/runtime/allocator/block_utils';

describe('TlsfAllocator - integrity', () => {
   const POOL_SIZE = 1024 * 1024;

   let buffer: ArrayBuffer;
   let allocator: TlsfAllocator;

   before_each(() => {
      buffer = new ArrayBuffer(POOL_SIZE);
      allocator = new TlsfAllocator(buffer);
   });

   it('should NOT leave neighboring blocks in a corrupt state after realloc growth', () => {
      const size = 32;

      const ptr_a = allocator.allocate(size);
      const ptr_b = allocator.allocate(size);
      const ptr_c = allocator.allocate(size);

      expect(ptr_a).not.to_be(NULLPTR);
      expect(ptr_b).not.to_be(NULLPTR);
      expect(ptr_c).not.to_be(NULLPTR);

      allocator.free(ptr_b);

      const hdr_c = block_header_from_user_ptr(ptr_c);
      expect(block_is_prev_free(allocator.views, hdr_c)).to_be(true, 'block c should see b as free');

      const new_size_a = size + MINIMAL_BLOCK_HEADER_SIZE + size;
      const ptr_a_new = allocator.reallocate(ptr_a, new_size_a);

      expect(ptr_a_new).to_be(ptr_a, 'growth should happen in-place');

      const is_corrupt = block_is_prev_free(allocator.views, hdr_c);

      expect(is_corrupt).to_be(false, 'block c must NOT think its predecessor is free after a grew into that space');

      expect(() => allocator.free(ptr_c)).not.to_throw('allocator should not crash when freeing a block following an in-place realloc growth');

      allocator.free(ptr_a);

      const stats = allocator.get_statistics();
      expect(stats.num_allocations_active).to_be(0, 'all memory should be reclaimed');
   });

   it('should maintain pool health during high-churn reallocations', () => {
      const iterations = 100;
      const pointers: Pointer[] = [];

      for (let i = 0; i < iterations; i++) {
         const p = allocator.allocate(16);

         if (p !== NULLPTR) {
            pointers.push(p);
         }
      }

      for (let i = 0; i < 500; i++) {
         const idx = Math.floor(Math.random() * pointers.length);
         const p = pointers[idx]!;

         if (Math.random() > 0.5) {
            const new_size = Math.random() > 0.5
               ? 32
               : 8;

            const new_p = allocator.reallocate(p, new_size);

            if (new_p !== NULLPTR) {
               pointers[idx] = new_p;
            }
         } else {
            allocator.free(p);

            const new_p = allocator.allocate(16);

            if (new_p !== NULLPTR) {
               pointers[idx] = new_p;
            } else {
               pointers.splice(idx, 1);
            }
         }
      }

      const final_alloc = allocator.allocate(32);
      expect(final_alloc).not.to_be(NULLPTR, 'pool should not exhaust if coalescing is working correctly');

      for (const p of pointers) {
         allocator.free(p);
      }

      if (final_alloc !== NULLPTR) {
         allocator.free(final_alloc);
      }

      const stats = allocator.get_statistics();
      expect(stats.num_allocations_active).to_be(0, 'pool leaked memory during churn');
   });
});