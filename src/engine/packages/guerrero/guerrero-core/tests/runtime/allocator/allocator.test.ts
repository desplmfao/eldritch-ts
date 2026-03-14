'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/tests/runtime/allocator/allocator.test.ts
 */

import { describe, expect, it, before_each } from '@eldritch-engine/test/index';

import type { Pointer } from '@eldritch-engine/type-utils/guerrero/index';
import { get_memory_views, type IMemoryViews } from '@eldritch-engine/type-utils/guerrero/views';

import { TlsfAllocator } from '@self/runtime/allocator/allocator';

import {
   ALIGN_SIZE,
   BLOCK_PAYLOAD_MIN_SIZE,
   MINIMAL_BLOCK_HEADER_SIZE,
   BLOCK_HEADER_FULL_SIZE,
   NULL_BLOCK_SENTINEL_OFFSET,
   NULLPTR,
   CONTROL_BLOCK_SIZE,
   STATS_STRUCT_SIZE,
   ALLOCATOR_LOCK_SIZE,
} from '@self/runtime/allocator/constants';

import {
   block_get_payload_size,
   block_is_free,
   block_is_prev_free,
   block_get_next_free_offset,
   block_get_prev_free_offset,
   block_user_ptr_from_header,
   block_header_from_user_ptr,
   block_get_prev_phys_block_offset,
   block_is_last,
   align_down,
   adjust_request_size,
   block_can_split,
   align_up,
} from '@self/runtime/allocator/block_utils';

interface TestBlockInfo {
   header_offset: Pointer;
   payload_size: number;
   is_free: boolean;
   is_prev_free: boolean;
   prev_phys_block_offset: Pointer;
   next_free_offset?: Pointer;
   prev_free_offset?: Pointer;
   user_ptr_offset: Pointer;
   is_last_block: boolean;
}

function get_block_info(
   views: IMemoryViews,
   block_header_offset: Pointer
): TestBlockInfo {
   const payload_size = block_get_payload_size(views, block_header_offset);
   const is_free_val = block_is_free(views, block_header_offset);

   const info: TestBlockInfo = {
      header_offset: block_header_offset,
      payload_size: payload_size,
      is_free: is_free_val,
      is_prev_free: block_is_prev_free(views, block_header_offset),
      user_ptr_offset: block_user_ptr_from_header(block_header_offset),
      prev_phys_block_offset: block_get_prev_phys_block_offset(views, block_header_offset),
      is_last_block: block_is_last(views, block_header_offset),
   };

   if (
      is_free_val
      && !info.is_last_block
      && payload_size >= BLOCK_PAYLOAD_MIN_SIZE
   ) {
      info.next_free_offset = block_get_next_free_offset(views, block_header_offset);
      info.prev_free_offset = block_get_prev_free_offset(views, block_header_offset);
   }

   return info;
}

describe('TlsfAllocator', () => {
   const POOL_OFFSET = 0;
   const DEFAULT_POOL_SIZE = 16384;
   const TLSF_INTERNAL_OVERHEAD = MINIMAL_BLOCK_HEADER_SIZE + BLOCK_HEADER_FULL_SIZE;

   let initial_pool_usable_payload: number;

   function setup_allocator_env(
      pool_size: number = DEFAULT_POOL_SIZE,
      offset: Pointer = POOL_OFFSET
   ): {
      allocator: TlsfAllocator,
      buffer: ArrayBuffer,
      views: IMemoryViews,
      initial_usable_payload: number;
   } {
      const host_buffer = new ArrayBuffer(pool_size + offset);
      const new_allocator = new TlsfAllocator(host_buffer, offset, pool_size);
      const views = get_memory_views(host_buffer);

      let lock_overhead = 0;

      /// #if RUNTIME_GUERRERO_ALLOCATOR_ATOMIC
      lock_overhead = ALLOCATOR_LOCK_SIZE;
      /// #endif

      let aligned_stats = 0;

      /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
      aligned_stats = align_up(STATS_STRUCT_SIZE, ALIGN_SIZE);
      /// #endif

      const aligned_control = align_up(CONTROL_BLOCK_SIZE, ALIGN_SIZE);

      const pre_block_overhead = align_up(lock_overhead + aligned_stats + aligned_control, ALIGN_SIZE);
      const total_overhead = TLSF_INTERNAL_OVERHEAD + pre_block_overhead;

      const usable_payload = align_down(pool_size - total_overhead, ALIGN_SIZE);
      initial_pool_usable_payload = usable_payload;

      return {
         allocator: new_allocator,
         buffer: host_buffer,
         views: views,
         initial_usable_payload: usable_payload
      };
   }

   describe('constructor', () => {
      /// #if IS_SAFETY_ENABLED
      it('should throw if initial pool size is zero or negative', () => {
         const main_test_buffer = new ArrayBuffer(100);

         expect(() => new TlsfAllocator(main_test_buffer, 0, 0)).to_throw(/pool size .* is too small/, 'should error for 0 size');
         expect(() => new TlsfAllocator(main_test_buffer, 0, -10)).to_throw(/pool size .* is too small/, 'should error for negative size');
      });
      /// #endif

      it('should correctly initialize a valid pool and set up initial block and sentinel', () => {
         const pool_size = 8192;

         const {
            allocator: local_allocator,
            views: host_views,
            initial_usable_payload: expected_first_block_payload
         } = setup_allocator_env(pool_size);

         expect(local_allocator.region_start_offset_in_buffer).to_be(POOL_OFFSET, 'region start check');
         expect(local_allocator.region_end_offset_in_buffer).to_be(POOL_OFFSET + pool_size, 'region end check');

         let lock_overhead = 0;

         /// #if RUNTIME_GUERRERO_ALLOCATOR_ATOMIC
         lock_overhead = ALLOCATOR_LOCK_SIZE;
         /// #endif

         let aligned_stats = 0;

         /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
         aligned_stats = align_up(STATS_STRUCT_SIZE, ALIGN_SIZE);
         /// #endif

         const aligned_control = align_up(CONTROL_BLOCK_SIZE, ALIGN_SIZE);
         const first_block_hdr_offset = POOL_OFFSET + align_up(lock_overhead + aligned_stats + aligned_control, ALIGN_SIZE);

         const first_block_info = get_block_info(host_views, first_block_hdr_offset);

         expect(first_block_info.payload_size).to_be(expected_first_block_payload, 'initial block payload size');
         expect(first_block_info.is_free).to_be(true, 'initial block should be free');
         expect(first_block_info.is_prev_free).to_be(false, 'initial block has no predecessor');

         const sentinel_hdr_offset = first_block_hdr_offset + MINIMAL_BLOCK_HEADER_SIZE + expected_first_block_payload;
         const sentinel_info = get_block_info(host_views, sentinel_hdr_offset);

         expect(sentinel_info.payload_size).to_be(0, 'sentinel block payload size should be 0');
         expect(sentinel_info.is_free).to_be(false, 'sentinel block should not be free');
         expect(sentinel_info.is_prev_free).to_be(true, 'sentinel block predecessor (initial block) is free');
         expect(sentinel_info.prev_phys_block_offset).to_be(first_block_hdr_offset, 'sentinel points back to initial block');
         expect(sentinel_info.is_last_block).to_be(true, 'sentinel is the last physical block');

         expect(first_block_info.next_free_offset).to_be(NULL_BLOCK_SENTINEL_OFFSET, 'initial block next free');
         expect(first_block_info.prev_free_offset).to_be(NULL_BLOCK_SENTINEL_OFFSET, 'initial block prev free');
      });

      /// #if IS_SAFETY_ENABLED
      it('should throw if pool size is too small for overhead and min block', () => {
         const main_test_buffer = new ArrayBuffer(4096);
         const too_small_size = 64;

         expect(() => new TlsfAllocator(main_test_buffer, 0, too_small_size))
            .to_throw(/pool size .* is too small/, 'pool too small for min block');
      });
      /// #endif
   });

   describe('allocate', () => {
      let allocator: TlsfAllocator;
      let main_views: IMemoryViews;
      let current_initial_usable_payload: number;

      before_each(() => {
         const env = setup_allocator_env(DEFAULT_POOL_SIZE);

         allocator = env.allocator;
         main_views = env.views;
         current_initial_usable_payload = env.initial_usable_payload;
      });

      it('should return NULLPTR for allocation of 0 bytes', () => {
         expect(allocator.allocate(0)).to_be(NULLPTR, '0 byte allocation');
      });

      it('should allocate a block of BLOCK_PAYLOAD_MIN_SIZE correctly', () => {
         const size_to_alloc = BLOCK_PAYLOAD_MIN_SIZE;
         const user_ptr = allocator.allocate(size_to_alloc);
         expect(user_ptr).not.to_be(NULLPTR, 'allocation success');

         const block_hdr = block_header_from_user_ptr(user_ptr);
         const block_info = get_block_info(main_views, block_hdr);

         expect(block_info.payload_size).to_be(size_to_alloc, 'allocated payload size');
         expect(block_info.is_free).to_be(false, 'block marked as used');

         const remainder_hdr = block_hdr + MINIMAL_BLOCK_HEADER_SIZE + size_to_alloc;
         const pool_end_offset = allocator.region_end_offset_in_buffer;

         if (remainder_hdr < pool_end_offset - MINIMAL_BLOCK_HEADER_SIZE) {
            const remainder_info = get_block_info(main_views, remainder_hdr);
            expect(remainder_info.is_free).to_be(true, 'remainder should be free');
            expect(remainder_info.is_prev_free).to_be(false, 'remainder should see its predecessor as used');
         }
      });

      it('should allocate multiple blocks correctly', () => {
         const size1 = 32;
         const size2 = 64;

         const ptr1 = allocator.allocate(size1);
         expect(ptr1).not.to_be(NULLPTR, 'alloc 1 success');
         const hdr1 = block_header_from_user_ptr(ptr1);
         const info1 = get_block_info(main_views, hdr1);
         expect(info1.payload_size).to_be(Math.max(size1, BLOCK_PAYLOAD_MIN_SIZE), 'payload 1 size');
         expect(info1.is_free).to_be(false, 'block 1 used');

         const ptr2 = allocator.allocate(size2);
         expect(ptr2).not.to_be(NULLPTR, 'alloc 2 success');
         const hdr2 = block_header_from_user_ptr(ptr2);
         const info2 = get_block_info(main_views, hdr2);
         expect(info2.payload_size).to_be(Math.max(size2, BLOCK_PAYLOAD_MIN_SIZE), 'payload 2 size');
         expect(info2.is_free).to_be(false, 'block 2 used');
         expect(info2.is_prev_free).to_be(false, 'block 2 sees block 1 as used');

         expect(hdr2).to_be(hdr1 + MINIMAL_BLOCK_HEADER_SIZE + info1.payload_size, 'block 2 follows block 1');
      });

      /// #if IS_SAFETY_ENABLED
      it('should throw if no suitable block is found (oom)', () => {
         // subtract 512 to account for TLSF sub-bucket search rounding
         const first_alloc_size = current_initial_usable_payload - 512;
         allocator.allocate(first_alloc_size);

         expect(() => allocator.allocate(100000)).to_throw(/failed to allocate .* OUT OF MEMORY!/, 'OOM expected');
      });
      /// #endif

      it('should split a larger free block and return the trimmed part', () => {
         const { allocator: local_allocator, views: local_views, initial_usable_payload: local_initial_usable_payload } = setup_allocator_env(8192);

         const alloc_size = 64;
         const user_ptr = local_allocator.allocate(alloc_size);
         expect(user_ptr).not.to_be(NULLPTR, 'alloc success');

         const block_hdr = block_header_from_user_ptr(user_ptr);
         const block_info = get_block_info(local_views, block_hdr);
         expect(block_info.payload_size).to_be(alloc_size, 'payload size match');
         expect(block_info.is_free).to_be(false, 'used check');

         const remainder_hdr = block_hdr + MINIMAL_BLOCK_HEADER_SIZE + alloc_size;
         const remainder_info = get_block_info(local_views, remainder_hdr);
         const expected_remainder_payload = local_initial_usable_payload - alloc_size - MINIMAL_BLOCK_HEADER_SIZE;
         expect(remainder_info.is_free).to_be(true, 'remainder free check');
         expect(remainder_info.payload_size).to_be(expected_remainder_payload, 'remainder payload size calculation');
         expect(remainder_info.is_prev_free).to_be(false, 'remainder sees prev as used');
      });

      it('should allocate most of the usable space if requested (minus sentinel)', () => {
         const { allocator: local_allocator, views: local_views, initial_usable_payload: local_initial_usable_payload } = setup_allocator_env(8136);

         // subtract 512 to stay within the mapping_search rounding window
         const request_size = local_initial_usable_payload - 512;
         const user_ptr = local_allocator.allocate(request_size);
         expect(user_ptr).not.to_be(NULLPTR, 'large allocation success');

         const block_hdr = block_header_from_user_ptr(user_ptr);
         const block_info = get_block_info(local_views, block_hdr);
         expect(block_info.payload_size).to_be(request_size, 'allocated payload');
         expect(block_info.is_free).to_be(false, 'used check');

         const next_hdr = block_hdr + MINIMAL_BLOCK_HEADER_SIZE + request_size;
         const next_info = get_block_info(local_views, next_hdr);
         expect(next_info.is_last_block).to_be(false, 'next block is not sentinel yet');
      });
   });

   describe('free', () => {
      let allocator: TlsfAllocator;
      let main_views: IMemoryViews;
      let current_initial_usable_payload: number;

      before_each(() => {
         const env = setup_allocator_env(DEFAULT_POOL_SIZE);

         allocator = env.allocator;
         main_views = env.views;
         current_initial_usable_payload = env.initial_usable_payload;
      });

      it('should do nothing if freeing a null/zero pointer (NULLPTR)', () => {
         allocator.free(NULLPTR);
      });

      it('should free a simple allocated block and coalesce with the initial remainder', () => {
         const alloc_size = 64;
         const user_ptr = allocator.allocate(alloc_size);
         const block_hdr = block_header_from_user_ptr(user_ptr);

         allocator.free(user_ptr);

         const block_info = get_block_info(main_views, block_hdr);
         expect(block_info.is_free).to_be(true, 'block should be marked free');
         const expected_merged_size = current_initial_usable_payload;
         expect(block_info.payload_size).to_be(expected_merged_size, 'should have coalesced back into full initial block');
      });

      it('should coalesce with next free block (which is the initial large remainder)', () => {
         const size1 = 32;
         const ptr1 = allocator.allocate(size1);
         const hdr1 = block_header_from_user_ptr(ptr1);

         allocator.free(ptr1);

         const merged_block_info = get_block_info(main_views, hdr1);
         expect(merged_block_info.is_free).to_be(true, 'free check');
         const expected_merged_size = current_initial_usable_payload;
         expect(merged_block_info.payload_size).to_be(expected_merged_size, 'forward coalesce check');
      });

      it('should coalesce with previous and next free blocks correctly', () => {
         const size1 = 32;
         const size2 = 48;
         const size3 = 64;

         const ptr_a = allocator.allocate(size1);
         const hdr_a = block_header_from_user_ptr(ptr_a);
         const ptr_b = allocator.allocate(size2);
         const ptr_c = allocator.allocate(size3);

         allocator.free(ptr_a);
         allocator.free(ptr_c);
         allocator.free(ptr_b);

         const final_block_info = get_block_info(main_views, hdr_a);
         expect(final_block_info.is_free).to_be(true, 'final block is free');
         expect(final_block_info.payload_size).to_be(current_initial_usable_payload, 'full pool coalesce');
      });

      it('should coalesce with both previous and next free blocks (a-b-c merge, b is freed last)', () => {
         const size_alloc = 32;
         const ptr_a = allocator.allocate(size_alloc);
         const hdr_a = block_header_from_user_ptr(ptr_a);
         const ptr_b = allocator.allocate(size_alloc);
         const ptr_c = allocator.allocate(size_alloc);

         allocator.free(ptr_a);
         allocator.free(ptr_c);
         allocator.free(ptr_b);

         const final_merged_block_info = get_block_info(main_views, hdr_a);
         expect(final_merged_block_info.is_free).to_be(true, 'is_free after double coalesce');
         expect(final_merged_block_info.payload_size).to_be(current_initial_usable_payload, 'payload size after double coalesce');
      });
   });

   describe('complex scenarios and edge cases', () => {
      it('allocate most memory, free all, then allocate again', () => {
         const { allocator, views, initial_usable_payload: test_usable_payload } = setup_allocator_env(16328);

         const test_alloc_size = test_usable_payload - 512;
         const ptr1 = allocator.allocate(test_alloc_size);
         const hdr1_info = get_block_info(views, block_header_from_user_ptr(ptr1));
         expect(hdr1_info.payload_size).to_be(test_alloc_size, 'high payload allocated');
         expect(ptr1).not.to_be(NULLPTR, 'high alloc success');

         allocator.free(ptr1);

         const half_size = Math.floor(test_usable_payload / 2);
         const ptr2 = allocator.allocate(half_size);
         expect(ptr2).not.to_be(NULLPTR, 'subsequent allocation success');
         const info2 = get_block_info(views, block_header_from_user_ptr(ptr2));
         const adjusted_half_size = adjust_request_size(half_size, ALIGN_SIZE);
         expect(info2.payload_size).to_be(adjusted_half_size, 'subsequent payload size match');
      });

      it('fragmentation, coalescing, and re-allocation', () => {
         const custom_pool_size = 4096;
         const { allocator, views, initial_usable_payload: current_test_usable_payload } = setup_allocator_env(custom_pool_size);

         const p1_size = 32;
         const p2_size = 64;
         const p3_size = 32;
         const p4_size = 128;

         const p1 = allocator.allocate(p1_size);
         const p2 = allocator.allocate(p2_size);
         const p3 = allocator.allocate(p3_size);
         const p4 = allocator.allocate(p4_size);

         expect(p1).not.to_be(NULLPTR, 'p1 success');
         expect(p2).not.to_be(NULLPTR, 'p2 success');
         expect(p3).not.to_be(NULLPTR, 'p3 success');
         expect(p4).not.to_be(NULLPTR, 'p4 success');

         allocator.free(p2);
         const info_B_after_free = get_block_info(views, block_header_from_user_ptr(p2));
         expect(info_B_after_free.is_free).to_be(true, 'p2 marked free');
         expect(info_B_after_free.payload_size).to_be(p2_size, 'p2 free size');

         allocator.free(p4);
         const hdr_D = block_header_from_user_ptr(p4);
         const info_D_merged = get_block_info(views, hdr_D);
         expect(info_D_merged.is_free).to_be(true, 'p4 marked free');

         let calculated_remainder_payload = current_test_usable_payload;
         calculated_remainder_payload -= (adjust_request_size(p1_size, ALIGN_SIZE) + MINIMAL_BLOCK_HEADER_SIZE);
         calculated_remainder_payload -= (adjust_request_size(p2_size, ALIGN_SIZE) + MINIMAL_BLOCK_HEADER_SIZE);
         calculated_remainder_payload -= (adjust_request_size(p3_size, ALIGN_SIZE) + MINIMAL_BLOCK_HEADER_SIZE);
         calculated_remainder_payload -= (adjust_request_size(p4_size, ALIGN_SIZE) + MINIMAL_BLOCK_HEADER_SIZE);
         const remainder_payload_after_all_allocs = calculated_remainder_payload;

         const expected_DR_size = adjust_request_size(p4_size, ALIGN_SIZE) + MINIMAL_BLOCK_HEADER_SIZE + remainder_payload_after_all_allocs;
         expect(info_D_merged.payload_size).to_be(expected_DR_size, 'p4 should have merged with end-of-pool remainder');


         const p5_size = 60;
         const adjusted_p5_size = adjust_request_size(p5_size, ALIGN_SIZE);
         const p5 = allocator.allocate(p5_size);
         expect(p5).to_be(p2, 'should reuse p2 hole');

         const p5_block_info = get_block_info(views, block_header_from_user_ptr(p5));

         if (block_can_split(views, block_header_from_user_ptr(p5), adjusted_p5_size)) {
            expect(p5_block_info.payload_size).to_be(adjusted_p5_size, 'p2 reused and split');
         } else {
            expect(p5_block_info.payload_size).to_be(p2_size, 'p2 reused without split');
         }

         const p6_size = 100;
         const adjusted_p6_size = adjust_request_size(p6_size, ALIGN_SIZE);
         const p6 = allocator.allocate(p6_size);
         expect(p6).to_be(p4, 'should reuse p4 merged hole');

         const p6_block_info = get_block_info(views, block_header_from_user_ptr(p6));
         expect(p6_block_info.payload_size).to_be(adjusted_p6_size, 'p4 hole split result');

         allocator.free(p1);
         allocator.free(p3);
         allocator.free(p5);

         const hdr_A = block_header_from_user_ptr(p1);
         const info_ABC_merged = get_block_info(views, hdr_A);
         expect(info_ABC_merged.is_free).to_be(true, 'merged A-B-C block is free');

         const p5_actual_size = get_block_info(views, block_header_from_user_ptr(p5)).payload_size;

         const expected_ABC_merged_size =
            adjust_request_size(p1_size, ALIGN_SIZE) + MINIMAL_BLOCK_HEADER_SIZE
            + p5_actual_size + MINIMAL_BLOCK_HEADER_SIZE
            + adjust_request_size(p3_size, ALIGN_SIZE);

         expect(info_ABC_merged.payload_size).to_be(expected_ABC_merged_size, 'A-B-C coalesced size');

         allocator.free(p6);

         const p8 = allocator.allocate(info_ABC_merged.payload_size);
         expect(p8).to_be(p1, 'reuse of large coalesced block');
         expect(get_block_info(views, block_header_from_user_ptr(p8)).payload_size).to_be(expected_ABC_merged_size, 'reallocated block size match');
      });
   });
});