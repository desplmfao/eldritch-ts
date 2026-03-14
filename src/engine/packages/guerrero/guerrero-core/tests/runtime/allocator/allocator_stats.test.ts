'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/tests/runtime/allocator/allocator_stats.test.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import { TlsfAllocator } from '@self/runtime/allocator/allocator';

import {
   ALIGN_SIZE,
   MINIMAL_BLOCK_HEADER_SIZE,
   BLOCK_HEADER_FULL_SIZE,
   NULLPTR,
   CONTROL_BLOCK_SIZE,
   STATS_STRUCT_SIZE
} from '@self/runtime/allocator/constants';

import { adjust_request_size, align_down, align_up } from '@self/runtime/allocator/block_utils';

/// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
describe('TlsfAllocator - statistics', () => {
   const POOL_SIZE = 16384;
   const ALIGNED_CONTROL_SIZE = align_up(CONTROL_BLOCK_SIZE, ALIGN_SIZE);
   const ALIGNED_STATS_SIZE = align_up(STATS_STRUCT_SIZE, ALIGN_SIZE);
   const POOL_OVERHEAD_REPORTED = MINIMAL_BLOCK_HEADER_SIZE + BLOCK_HEADER_FULL_SIZE + CONTROL_BLOCK_SIZE;

   let allocator: TlsfAllocator;
   let main_buffer: ArrayBuffer;
   let expected_initial_free_payload: number;

   before_each(() => {
      main_buffer = new ArrayBuffer(POOL_SIZE);
      allocator = new TlsfAllocator(main_buffer);

      const lock_overhead = 0;

      const tlsf_internal = MINIMAL_BLOCK_HEADER_SIZE + BLOCK_HEADER_FULL_SIZE;
      const pre_block_overhead = align_up(lock_overhead + ALIGNED_STATS_SIZE + ALIGNED_CONTROL_SIZE, ALIGN_SIZE);
      const unaligned_payload = POOL_SIZE - pre_block_overhead - tlsf_internal;

      expected_initial_free_payload = align_down(unaligned_payload, ALIGN_SIZE);
   });

   describe('constructor', () => {
      it('should initialize statistics correctly', () => {
         const stats = allocator.get_statistics();

         expect(stats.pool_total_bytes).to_be(POOL_SIZE, 'pool_total_bytes');
         expect(stats.pool_overhead_bytes).to_be(POOL_OVERHEAD_REPORTED, 'pool_overhead_bytes');

         expect(stats.payload_bytes_in_use).to_be(0, 'payload_bytes_in_use');
         expect(stats.overhead_bytes_in_use).to_be(0, 'overhead_bytes_in_use');
         expect(stats.total_bytes_in_use).to_be(0, 'total_bytes_in_use');
         expect(stats.num_allocations_active).to_be(0, 'num_allocations_active');

         expect(stats.num_free_blocks_active).to_be(1, 'num_free_blocks_active (initial block)');
         expect(stats.payload_bytes_free).to_be(expected_initial_free_payload, 'payload_bytes_free');
         expect(stats.overhead_bytes_free).to_be(BLOCK_HEADER_FULL_SIZE, 'overhead_bytes_free (full free header)');
         expect(stats.total_bytes_free).to_be(expected_initial_free_payload + BLOCK_HEADER_FULL_SIZE, 'total_bytes_free');

         expect(stats.peak_num_allocations).to_be(0, 'peak_num_allocations');
         expect(stats.peak_payload_bytes_in_use).to_be(0, 'peak_payload_bytes_in_use');

         expect(stats.total_allocate_calls).to_be(0, 'total_allocate_calls');
         expect(stats.total_free_calls).to_be(0, 'total_free_calls');
         expect(stats.total_reallocate_calls).to_be(0, 'total_reallocate_calls');
      });
   });

   describe('allocate', () => {
      it('should update stats correctly on a successful allocation (with split)', () => {
         const size = 64;
         const adjusted_size = adjust_request_size(size, ALIGN_SIZE);
         allocator.allocate(size);

         const stats = allocator.get_statistics();
         expect(stats.total_allocate_calls).to_be(1, 'total_allocate_calls');
         expect(stats.successful_allocate_calls).to_be(1, 'successful_allocate_calls');
         expect(stats.failed_allocate_calls).to_be(0, 'failed_allocate_calls');
         expect(stats.num_allocations_active).to_be(1, 'num_allocations_active');
         expect(stats.payload_bytes_in_use).to_be(adjusted_size, 'payload_bytes_in_use');
         expect(stats.overhead_bytes_in_use).to_be(MINIMAL_BLOCK_HEADER_SIZE, 'overhead_bytes_in_use');
         expect(stats.total_bytes_in_use).to_be(adjusted_size + MINIMAL_BLOCK_HEADER_SIZE, 'total_bytes_in_use');
         expect(stats.peak_num_allocations).to_be(1, 'peak_num_allocations');
         expect(stats.peak_payload_bytes_in_use).to_be(adjusted_size, 'peak_payload_bytes_in_use');

         expect(stats.num_free_blocks_active).to_be(1, 'num_free_blocks_active (remainder block)');
         const expected_free_payload = expected_initial_free_payload - adjusted_size - MINIMAL_BLOCK_HEADER_SIZE;
         expect(stats.payload_bytes_free).to_be(expected_free_payload, 'payload_bytes_free after split');
         expect(stats.overhead_bytes_free).to_be(BLOCK_HEADER_FULL_SIZE, 'overhead_bytes_free');
         expect(stats.total_bytes_free).to_be(expected_free_payload + BLOCK_HEADER_FULL_SIZE, 'total_bytes_free after split');
      });

      it('should update stats correctly on a failed allocation', () => {
         expect(() => allocator.allocate(POOL_SIZE)).to_throw(/OUT OF MEMORY/);

         const stats = allocator.get_statistics();
         expect(stats.total_allocate_calls).to_be(1, 'total_allocate_calls');
         expect(stats.failed_allocate_calls).to_be(1, 'failed_allocate_calls');
         expect(stats.successful_allocate_calls).to_be(0, 'successful_allocate_calls');
         expect(stats.num_allocations_active).to_be(0, 'num_allocations_active');
         expect(stats.total_bytes_in_use).to_be(0, 'total_bytes_in_use');
      });
   });

   describe('free', () => {
      it('should update stats correctly on a successful free (with coalesce)', () => {
         const size = 128;
         const ptr = allocator.allocate(size);
         allocator.free(ptr);

         const stats = allocator.get_statistics();
         expect(stats.total_free_calls).to_be(1, 'total_free_calls');
         expect(stats.successful_free_calls).to_be(1, 'successful_free_calls');
         expect(stats.num_allocations_active).to_be(0, 'num_allocations_active');
         expect(stats.total_bytes_in_use).to_be(0, 'total_bytes_in_use');
         expect(stats.num_free_blocks_active).to_be(1, 'num_free_blocks_active (back to single pool)');
         expect(stats.payload_bytes_free).to_be(expected_initial_free_payload, 'payload_bytes_free');
         expect(stats.total_bytes_free).to_be(expected_initial_free_payload + BLOCK_HEADER_FULL_SIZE, 'total_bytes_free');
      });

      it('should increment call count but not success count on freeing a null pointer', () => {
         allocator.free(NULLPTR);
         const stats = allocator.get_statistics();

         expect(stats.total_free_calls).to_be(1, 'total_free_calls');
         expect(stats.successful_free_calls).to_be(0, 'successful_free_calls (null is nop)');
      });
   });

   describe('reallocate', () => {
      it('should update stats correctly when shrinking in place', () => {
         const ptr = allocator.allocate(128);
         const stats_before = allocator.get_statistics();

         const new_size = 64;
         const adjusted_new_size = adjust_request_size(new_size, ALIGN_SIZE);
         allocator.reallocate(ptr, new_size);

         const stats_after = allocator.get_statistics();
         expect(stats_after.total_reallocate_calls).to_be(1, 'total_reallocate_calls');
         expect(stats_after.num_allocations_active).to_be(1, 'num_allocations_active');
         expect(stats_after.payload_bytes_in_use).to_be(adjusted_new_size, 'payload_bytes_in_use (shrunk)');
         expect(stats_after.num_free_blocks_active).to_be(stats_before.num_free_blocks_active, 'num_free_blocks_active (shrunk in-place, remainder merged with next)');
      });

      it('should update stats correctly when growing in place by merging', () => {
         const ptr1 = allocator.allocate(64);
         const ptr2 = allocator.allocate(64);
         allocator.free(ptr2);
         const stats_before = allocator.get_statistics();

         const new_size = 100;
         allocator.reallocate(ptr1, new_size);

         const stats_after = allocator.get_statistics();
         expect(stats_after.total_reallocate_calls).to_be(1, 'total_reallocate_calls');
         expect(stats_after.num_allocations_active).to_be(1, 'num_allocations_active');
         expect(stats_after.num_free_blocks_active).to_be(stats_before.num_free_blocks_active, 'num_free_blocks_active');
      });

      it('should update stats correctly when moving (alloc-copy-free)', () => {
         const ptr1 = allocator.allocate(64);
         const ptr2 = allocator.allocate(64);
         const stats_before = allocator.get_statistics();

         allocator.reallocate(ptr1, 128);

         const stats_after = allocator.get_statistics();
         expect(stats_after.total_reallocate_calls).to_be(1, 'total_reallocate_calls');
         expect(stats_after.total_allocate_calls).to_be(3, 'total_allocate_calls (init_p1, init_p2, realloc_p1)');
         expect(stats_after.total_free_calls).to_be(1, 'total_free_calls (old_p1 freed after copy)');
         expect(stats_after.num_allocations_active).to_be(2, 'num_allocations_active (obstacle + new_p1)');
      });
   });

   describe('peak values', () => {
      it('should track peak allocations and payload correctly', () => {
         const size = 64;
         const adjusted_size = adjust_request_size(size, ALIGN_SIZE);

         const p1 = allocator.allocate(size);
         const p2 = allocator.allocate(size);
         const p3 = allocator.allocate(size);

         let stats = allocator.get_statistics();
         expect(stats.num_allocations_active).to_be(3, 'active count check 1');
         expect(stats.peak_num_allocations).to_be(3, 'peak count check 1');
         expect(stats.payload_bytes_in_use).to_be(adjusted_size * 3, 'payload in use check 1');
         expect(stats.peak_payload_bytes_in_use).to_be(adjusted_size * 3, 'peak payload check 1');

         allocator.free(p2);

         stats = allocator.get_statistics();
         expect(stats.num_allocations_active).to_be(2, 'active count check 2');
         expect(stats.peak_num_allocations).to_be(3, 'peak count remains at max');
         expect(stats.payload_bytes_in_use).to_be(adjusted_size * 2, 'payload in use check 2');
         expect(stats.peak_payload_bytes_in_use).to_be(adjusted_size * 3, 'peak payload remains at max');

         const p4 = allocator.allocate(size);
         stats = allocator.get_statistics();
         expect(stats.num_allocations_active).to_be(3, 'active count check 3');
         expect(stats.peak_num_allocations).to_be(3, 'peak count unchanged');
         expect(stats.payload_bytes_in_use).to_be(adjusted_size * 3, 'payload in use check 3');
         expect(stats.peak_payload_bytes_in_use).to_be(adjusted_size * 3, 'peak payload unchanged');

         const p5 = allocator.allocate(size * 2);
         const adjusted_large_size = adjust_request_size(size * 2, ALIGN_SIZE);
         stats = allocator.get_statistics();
         expect(stats.num_allocations_active).to_be(4, 'active count check 4');
         expect(stats.peak_num_allocations).to_be(4, 'peak count updated');
         const new_total_payload = adjusted_size * 3 + adjusted_large_size;
         expect(stats.payload_bytes_in_use).to_be(new_total_payload, 'payload in use check 4');
         expect(stats.peak_payload_bytes_in_use).to_be(new_total_payload, 'peak payload updated');
      });
   });
});
/// #endif