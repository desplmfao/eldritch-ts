'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/tests/runtime/allocator/block_utils.test.ts
 */

import { describe, expect, it } from '@eldritch-engine/test/index';

import type { Pointer } from '@eldritch-engine/type-utils/guerrero/index';
import { get_memory_views, type IMemoryViews } from '@eldritch-engine/type-utils/guerrero/views';

import {
   block_set_payload_size,
   block_get_payload_size,
   block_is_free,
   block_set_free,
   block_set_used,
   block_is_prev_free,
   block_set_prev_free,
   block_set_prev_used,
   block_is_last,
   block_header_from_user_ptr,
   block_user_ptr_from_header,
   block_set_next_free_offset,
   block_get_next_free_offset,
   block_set_prev_free_offset,
   block_get_prev_free_offset,
   block_set_prev_phys_block_offset,
   block_get_prev_phys_block_offset,
   block_next_header_offset,
   block_prev_header_offset,
   block_link_next,
   block_mark_as_free,
   block_mark_as_used,
   align_up,
   adjust_request_size,
   block_can_split,
   block_split,
   block_absorb,
   align_ptr,
   align_down
} from '@self/runtime/allocator/block_utils';

import {
   OFFSET_SIZE,
   BLOCK_HEADER_FREE_BIT,
   BLOCK_HEADER_PREV_FREE_BIT,
   BLOCK_USER_PTR_TO_HEADER_OFFSET,
   MINIMAL_BLOCK_HEADER_SIZE,
   ALIGN_SIZE,
   BLOCK_PAYLOAD_MIN_SIZE,
   MIN_PHYSICAL_BLOCK_SIZE,
   POINTER_SIZE,
   SIZE_T_SIZE,
   BLOCK_PAYLOAD_MAX_SIZE,
} from '@self/runtime/allocator/constants';

function create_test_env(size: number = 256): {
   buffer: ArrayBuffer,
   views: IMemoryViews;
} {
   const buffer = new ArrayBuffer(size);
   const views = get_memory_views(buffer);

   return {
      buffer,
      views
   };
}

describe('TlsfAllocator - block utilities', () => {
   describe('size and status bit manipulation', () => {
      it('should set and get payload size correctly, preserving flags', () => {
         const { views } = create_test_env();

         const block_header_offset: Pointer = 0;
         const payload_size = 128;

         views.u32[(block_header_offset + OFFSET_SIZE) >> 2] = BLOCK_HEADER_FREE_BIT | BLOCK_HEADER_PREV_FREE_BIT;
         block_set_payload_size(views, block_header_offset, payload_size);

         let current_size_val = views.u32[(block_header_offset + OFFSET_SIZE) >> 2];
         expect(current_size_val).to_be(payload_size | BLOCK_HEADER_FREE_BIT | BLOCK_HEADER_PREV_FREE_BIT, 'flags should be preserved after set');
         expect(block_get_payload_size(views, block_header_offset)).to_be(payload_size, 'getter should return clean payload size');

         views.u32[(block_header_offset + OFFSET_SIZE) >> 2] = payload_size;
         block_set_payload_size(views, block_header_offset, payload_size + 16);

         current_size_val = views.u32[(block_header_offset + OFFSET_SIZE) >> 2];
         expect(current_size_val).to_be(payload_size + 16, 'raw size after update');
         expect(block_get_payload_size(views, block_header_offset)).to_be(payload_size + 16, 'updated payload size');
      });

      it('should correctly report payload size when all flags are set', () => {
         const { views } = create_test_env();

         const block_header_offset: Pointer = 16;
         const payload_size = 256;
         const flags = BLOCK_HEADER_FREE_BIT | BLOCK_HEADER_PREV_FREE_BIT;

         views.u32[(block_header_offset + OFFSET_SIZE) >> 2] = payload_size | flags;
         expect(block_get_payload_size(views, block_header_offset)).to_be(payload_size, 'size bitmask extraction check');
      });

      it('should set and check FREE status bit', () => {
         const { views } = create_test_env();

         const block_header_offset: Pointer = 0;

         block_set_payload_size(views, block_header_offset, 64);
         expect(block_is_free(views, block_header_offset)).to_be(false, 'initially used');

         block_set_free(views, block_header_offset);
         expect(block_is_free(views, block_header_offset)).to_be(true, 'should be marked free');
         expect(block_get_payload_size(views, block_header_offset)).to_be(64, 'payload size preserved');

         block_set_used(views, block_header_offset);
         expect(block_is_free(views, block_header_offset)).to_be(false, 'should be marked used');
         expect(block_get_payload_size(views, block_header_offset)).to_be(64, 'payload size preserved after used flag');
      });

      it('should set and check PREV_FREE status bit', () => {
         const { views } = create_test_env();

         const block_header_offset: Pointer = 0;

         block_set_payload_size(views, block_header_offset, 32);
         expect(block_is_prev_free(views, block_header_offset)).to_be(false, 'initially prev used');

         block_set_prev_free(views, block_header_offset);
         expect(block_is_prev_free(views, block_header_offset)).to_be(true, 'should be marked prev free');
         expect(block_get_payload_size(views, block_header_offset)).to_be(32, 'payload size check');

         block_set_prev_used(views, block_header_offset);
         expect(block_is_prev_free(views, block_header_offset)).to_be(false, 'should be marked prev used');
         expect(block_get_payload_size(views, block_header_offset)).to_be(32, 'payload size check 2');
      });

      it('block_is_last should identify sentinel blocks (payload size 0)', () => {
         const { views } = create_test_env();

         const block1_hdr: Pointer = 0;
         const block2_hdr: Pointer = 32;

         block_set_payload_size(views, block1_hdr, 0);
         block_set_payload_size(views, block2_hdr, 16);
         expect(block_is_last(views, block1_hdr)).to_be(true, '0 size is sentinel');
         expect(block_is_last(views, block2_hdr)).to_be(false, 'non-zero size is not sentinel');
      });
   });

   describe('pointer conversions', () => {
      it('should convert between user pointer and block header offset correctly', () => {
         const user_ptr: Pointer = 100;
         const expected_header_offset = user_ptr - BLOCK_USER_PTR_TO_HEADER_OFFSET;

         expect(block_header_from_user_ptr(user_ptr)).to_be(expected_header_offset, 'user to header match');
         expect(block_user_ptr_from_header(expected_header_offset)).to_be(user_ptr, 'header to user match');
         expect(block_user_ptr_from_header(block_header_from_user_ptr(user_ptr))).to_be(user_ptr, 'roundtrip check');
      });

      it('should handle zero offset for pointer conversions', () => {
         const user_ptr_zero: Pointer = BLOCK_USER_PTR_TO_HEADER_OFFSET;

         expect(block_header_from_user_ptr(user_ptr_zero)).to_be(0, 'header 0 to user ptr');
         expect(block_user_ptr_from_header(0)).to_be(user_ptr_zero, 'user ptr back to header 0');
      });
   });

   describe('free List pointer manipulation (for free blocks)', () => {
      it('should set and get next_free_offset', () => {
         const { views } = create_test_env();

         const block_header_offset: Pointer = POINTER_SIZE + SIZE_T_SIZE;
         const next_free: Pointer = 0xABCD;

         block_set_next_free_offset(views, block_header_offset, next_free);
         expect(block_get_next_free_offset(views, block_header_offset)).to_be(next_free, 'next_free pointer match');
      });

      it('should set and get prev_free_offset', () => {
         const { views } = create_test_env();

         const block_header_offset: Pointer = 0;
         const prev_free: Pointer = 0x1234;

         block_set_prev_free_offset(views, block_header_offset, prev_free);
         expect(block_get_prev_free_offset(views, block_header_offset)).to_be(prev_free, 'prev_free pointer match');
      });
   });

   describe('physical block navigation and linking', () => {
      it('should set and get prev_phys_block_offset', () => {
         const { views } = create_test_env();

         const block_header_offset: Pointer = MINIMAL_BLOCK_HEADER_SIZE + 64;
         const prev_phys_block_hdr: Pointer = 16;

         block_set_prev_phys_block_offset(views, block_header_offset, prev_phys_block_hdr);
         expect(block_get_prev_phys_block_offset(views, block_header_offset)).to_be(prev_phys_block_hdr, 'prev_phys pointer match');
      });

      it('block_next_header_offset should calculate offset of the next physical block', () => {
         const { views } = create_test_env();

         const current_block_hdr: Pointer = 16;
         const payload_size = 64;

         block_set_payload_size(views, current_block_hdr, payload_size);
         const expected_next_hdr = current_block_hdr + MINIMAL_BLOCK_HEADER_SIZE + payload_size;
         expect(block_next_header_offset(views, current_block_hdr)).to_be(expected_next_hdr, 'next block boundary calculation');
      });

      it('block_prev_header_offset should return prev_phys_block_offset if prev is free', () => {
         const { views } = create_test_env();

         const prev_block_hdr: Pointer = 0;
         const current_block_hdr: Pointer = MINIMAL_BLOCK_HEADER_SIZE + 64;

         block_set_prev_phys_block_offset(views, current_block_hdr, prev_block_hdr);
         block_set_prev_free(views, current_block_hdr);
         expect(block_prev_header_offset(views, current_block_hdr)).to_be(prev_block_hdr, 'should return backlink when prev is free');
      });

      /// #if IS_SAFETY_ENABLED
      it('block_prev_header_offset should throw if prev block is not free', () => {
         const { views } = create_test_env();

         const current_block_hdr: Pointer = MINIMAL_BLOCK_HEADER_SIZE + 64;

         block_set_prev_used(views, current_block_hdr);
         expect(() => block_prev_header_offset(views, current_block_hdr))
            .to_throw(/previous block must be free/, 'safety check on backlink use');
      });
      /// #endif

      it('block_link_next should set prev_phys_block_offset on the next block', () => {
         const { views } = create_test_env();

         const current_block_hdr: Pointer = 0;
         const payload_size = 64;

         block_set_payload_size(views, current_block_hdr, payload_size);

         const next_block_hdr_actual = block_link_next(views, current_block_hdr);
         const expected_next_hdr = current_block_hdr + MINIMAL_BLOCK_HEADER_SIZE + payload_size;
         expect(next_block_hdr_actual).to_be(expected_next_hdr, 'returned next header match');
         expect(block_get_prev_phys_block_offset(views, next_block_hdr_actual)).to_be(current_block_hdr, 'backlink verified on neighbor');
      });

      it('block_mark_as_free should set flags and link', () => {
         const { views } = create_test_env();

         const block_to_free_hdr: Pointer = 0;
         const payload_size = 64;

         block_set_payload_size(views, block_to_free_hdr, payload_size);

         const next_block_initial_offset = block_to_free_hdr + MINIMAL_BLOCK_HEADER_SIZE + payload_size;
         block_set_prev_phys_block_offset(views, next_block_initial_offset, 9999);
         block_mark_as_free(views, block_to_free_hdr);
         expect(block_is_free(views, block_to_free_hdr)).to_be(true, 'block marked free');

         const next_block_hdr = block_next_header_offset(views, block_to_free_hdr);
         expect(block_is_prev_free(views, next_block_hdr)).to_be(true, 'neighbor sees prev as free');
         expect(block_get_prev_phys_block_offset(views, next_block_hdr)).to_be(block_to_free_hdr, 'neighbor backlink updated');
      });

      it('block_mark_as_used should set flags and update next', () => {
         const { views } = create_test_env();

         const block_to_use_hdr: Pointer = 0;
         const payload_size = 128;
         block_set_payload_size(views, block_to_use_hdr, payload_size);
         block_set_free(views, block_to_use_hdr);

         const next_block_hdr = block_next_header_offset(views, block_to_use_hdr);
         block_set_prev_free(views, next_block_hdr);
         block_mark_as_used(views, block_to_use_hdr);
         expect(block_is_free(views, block_to_use_hdr)).to_be(false, 'block marked as used');
         expect(block_is_prev_free(views, next_block_hdr)).to_be(false, 'neighbor sees prev as used');
      });

      it('block_mark_as_free when next block is sentinel', () => {
         const { views } = create_test_env(128);

         const block_hdr: Pointer = 0;
         const payload_size = 32;
         block_set_payload_size(views, block_hdr, payload_size);

         const sentinel_hdr = block_next_header_offset(views, block_hdr);
         block_set_payload_size(views, sentinel_hdr, 0);
         block_set_prev_phys_block_offset(views, sentinel_hdr, block_hdr);
         block_set_prev_used(views, sentinel_hdr);

         block_mark_as_free(views, block_hdr);
         expect(block_is_free(views, block_hdr)).to_be(true, 'block marked free before sentinel');
         expect(block_is_prev_free(views, sentinel_hdr)).to_be(true, 'sentinel updated');
         expect(block_get_prev_phys_block_offset(views, sentinel_hdr)).to_be(block_hdr, 'sentinel backlink maintained');
      });
   });

   describe('alignment utilities', () => {
      it('align_up should work correctly for various values and alignments', () => {
         expect(align_up(0, 4)).to_be(0, '0 aligned to 4');
         expect(align_up(1, 4)).to_be(4, '1 aligned up to 4');
         expect(align_up(4, 4)).to_be(4, '4 aligned to 4');
         expect(align_up(7, 4)).to_be(8, '7 aligned up to 8');
         expect(align_up(8, 4)).to_be(8, '8 aligned to 4');
         expect(align_up(9, 4)).to_be(12, '9 aligned up to 12');
         expect(align_up(12, ALIGN_SIZE)).to_be(16, '12 aligned up to system align');
         expect(align_up(13, ALIGN_SIZE)).to_be(16, '13 aligned up to system align');
         expect(align_up(15, 8)).to_be(16, '15 aligned up to 8');
         expect(align_up(16, 8)).to_be(16, '16 aligned to 8');

         /// #if IS_SAFETY_ENABLED
         expect(() => align_up(7, 3)).to_throw('alignment must be a power of two and non-zero', 'invalid align power of 2');
         expect(() => align_up(7, 0)).to_throw('alignment must be a power of two and non-zero', 'invalid align 0');
         expect(() => align_up(7, -4)).to_throw('alignment must be a power of two and non-zero', 'invalid align negative');
         /// #endif
      });

      it('align_down should work correctly', () => {
         expect(align_down(0, 4)).to_be(0, '0 aligned down 4');
         expect(align_down(1, 4)).to_be(0, '1 aligned down to 0');
         expect(align_down(3, 4)).to_be(0, '3 aligned down to 0');
         expect(align_down(4, 4)).to_be(4, '4 aligned down 4');
         expect(align_down(7, 4)).to_be(4, '7 aligned down to 4');
         expect(align_down(8, ALIGN_SIZE)).to_be(8, '8 aligned down to system align');
         expect(align_down(15, 8)).to_be(8, '15 aligned down to 8');
         expect(align_down(16, 8)).to_be(16, '16 aligned down to 16');

         /// #if IS_SAFETY_ENABLED
         expect(() => align_down(7, 3)).to_throw('alignment must be a power of two and non-zero', 'invalid power of 2');
         expect(() => align_down(7, 0)).to_throw('alignment must be a power of two and non-zero', 'invalid align 0');
         /// #endif
      });

      it('align_ptr should work like align_up', () => {
         expect(align_ptr(7, 4)).to_be(8, 'ptr align up match');
         expect(align_ptr(8, 4)).to_be(8, 'ptr align match');

         /// #if IS_SAFETY_ENABLED
         expect(() => align_ptr(7, 3)).to_throw('alignment must be a power of two and non-zero', 'invalid align check');
         /// #endif
      });
   });

   describe('size adjustment', () => {
      it('adjust_request_size should align and enforce minimum payload size', () => {
         expect(adjust_request_size(0, ALIGN_SIZE)).to_be(0, '0 byte request');
         expect(adjust_request_size(1, ALIGN_SIZE)).to_be(BLOCK_PAYLOAD_MIN_SIZE, '1 byte adjusted to min');
         expect(adjust_request_size(4, ALIGN_SIZE)).to_be(BLOCK_PAYLOAD_MIN_SIZE, '4 byte adjusted to min');
         expect(adjust_request_size(8, ALIGN_SIZE)).to_be(BLOCK_PAYLOAD_MIN_SIZE, '8 byte match min');
         expect(adjust_request_size(10, ALIGN_SIZE)).to_be(16, '10 byte align up to 16');
         expect(adjust_request_size(12, ALIGN_SIZE)).to_be(16, '12 byte align up to 16');
         expect(adjust_request_size(13, ALIGN_SIZE)).to_be(16, '13 byte align up to 16');

         expect(adjust_request_size(1, 8)).to_be(BLOCK_PAYLOAD_MIN_SIZE, 'align override check (low)');
         expect(adjust_request_size(9, 8)).to_be(16, 'align override check (mid)');
         expect(adjust_request_size(BLOCK_PAYLOAD_MIN_SIZE - 1, ALIGN_SIZE)).to_be(BLOCK_PAYLOAD_MIN_SIZE, 'just under min check');
         expect(adjust_request_size(BLOCK_PAYLOAD_MIN_SIZE, ALIGN_SIZE)).to_be(BLOCK_PAYLOAD_MIN_SIZE, 'exactly min check');
         expect(adjust_request_size(BLOCK_PAYLOAD_MIN_SIZE + 1, ALIGN_SIZE)).to_be(align_up(BLOCK_PAYLOAD_MIN_SIZE + 1, ALIGN_SIZE), 'just over min check');
      });

      it('adjust_request_size should handle alignment parameter correctly', () => {
         const custom_align = 16;

         expect(adjust_request_size(1, custom_align)).to_be(custom_align, 'align 1 to 16');
         expect(adjust_request_size(10, custom_align)).to_be(custom_align, 'align 10 to 16');
         expect(adjust_request_size(17, custom_align)).to_be(32, 'align 17 to 32');
      });

      it('adjust_request_size should return 0 if requested size (after alignment) meets or exceeds BLOCK_PAYLOAD_MAX_SIZE', () => {
         expect(adjust_request_size(BLOCK_PAYLOAD_MAX_SIZE, ALIGN_SIZE)).to_be(0, 'max size request check');

         if (BLOCK_PAYLOAD_MAX_SIZE > ALIGN_SIZE) {
            expect(adjust_request_size(BLOCK_PAYLOAD_MAX_SIZE - (ALIGN_SIZE - 1), ALIGN_SIZE)).to_be(0, 'just under max unaligned check');
         }

         expect(adjust_request_size(BLOCK_PAYLOAD_MAX_SIZE + 1, ALIGN_SIZE)).to_be(0, 'over max request check');
         expect(adjust_request_size(BLOCK_PAYLOAD_MAX_SIZE + ALIGN_SIZE, ALIGN_SIZE)).to_be(0, 'well over max request check');

         const size_just_under_max = BLOCK_PAYLOAD_MAX_SIZE - ALIGN_SIZE;

         if (size_just_under_max >= BLOCK_PAYLOAD_MIN_SIZE) {
            expect(adjust_request_size(size_just_under_max, ALIGN_SIZE)).to_be(size_just_under_max, 'size just under max boundary');
         } else {
            expect(adjust_request_size(size_just_under_max, ALIGN_SIZE)).to_be(BLOCK_PAYLOAD_MIN_SIZE, 'size boundary fallback');
         }

         const slightly_smaller_unaligned = BLOCK_PAYLOAD_MAX_SIZE - (ALIGN_SIZE + 1);

         if (slightly_smaller_unaligned > 0) {
            const expected_aligned_slightly_smaller = align_up(slightly_smaller_unaligned, ALIGN_SIZE);

            if (expected_aligned_slightly_smaller < BLOCK_PAYLOAD_MAX_SIZE) {
               if (expected_aligned_slightly_smaller >= BLOCK_PAYLOAD_MIN_SIZE) {
                  expect(adjust_request_size(slightly_smaller_unaligned, ALIGN_SIZE)).to_be(expected_aligned_slightly_smaller, 'unaligned just under max check');
               } else {
                  expect(adjust_request_size(slightly_smaller_unaligned, ALIGN_SIZE)).to_be(BLOCK_PAYLOAD_MIN_SIZE, 'min fallback');
               }
            } else {
               expect(adjust_request_size(slightly_smaller_unaligned, ALIGN_SIZE)).to_be(0, 'overflow on align check');
            }
         }
      });
   });

   describe('block splitting and merging', () => {
      it('block_can_split identifies if a block can be split', () => {
         const { views } = create_test_env(512);

         const block_hdr = 0;
         const request_payload_size = 32;

         block_set_payload_size(views, block_hdr, 47);
         expect(block_can_split(views, block_hdr, request_payload_size)).to_be(false, 'block too small to split');

         block_set_payload_size(views, block_hdr, request_payload_size + MIN_PHYSICAL_BLOCK_SIZE);
         expect(block_can_split(views, block_hdr, request_payload_size)).to_be(true, 'block exactly large enough to split');

         block_set_payload_size(views, block_hdr, 100);
         expect(block_can_split(views, block_hdr, request_payload_size)).to_be(true, 'block plenty large enough to split');
      });

      it('block_can_split should handle edge case for remainder being exactly MIN_PAYLOAD_SIZE', () => {
         const { views } = create_test_env(512);

         const block_hdr = 0;
         const request_payload_size = 64;
         const current_payload_size = request_payload_size + MINIMAL_BLOCK_HEADER_SIZE + BLOCK_PAYLOAD_MIN_SIZE;

         block_set_payload_size(views, block_hdr, current_payload_size);
         expect(block_can_split(views, block_hdr, request_payload_size)).to_be(true, 'exactly room for remainder header and min payload');

         block_set_payload_size(views, block_hdr, current_payload_size - 1);
         expect(block_can_split(views, block_hdr, request_payload_size)).to_be(false, 'one byte short of being able to split');
      });


      it('block_split should split a block correctly', () => {
         const { views } = create_test_env(512);

         const original_block_hdr = 0;
         const original_payload_size = 100;
         const request_payload_size = 32;

         block_set_payload_size(views, original_block_hdr, original_payload_size);

         const remainder_block_hdr = block_split(views, original_block_hdr, request_payload_size);
         expect(block_get_payload_size(views, original_block_hdr)).to_be(request_payload_size, 'shrunk block payload size');

         const expected_remainder_hdr_offset = original_block_hdr + MINIMAL_BLOCK_HEADER_SIZE + request_payload_size;
         expect(remainder_block_hdr).to_be(expected_remainder_hdr_offset, 'remainder header offset');

         const expected_remainder_payload_size = original_payload_size - request_payload_size - MINIMAL_BLOCK_HEADER_SIZE;
         expect(block_get_payload_size(views, remainder_block_hdr)).to_be(expected_remainder_payload_size, 'remainder payload size');
         expect(block_is_free(views, remainder_block_hdr)).to_be(true, 'remainder should be marked free');

         const block_after_remainder_hdr = block_next_header_offset(views, remainder_block_hdr);
         expect(block_get_prev_phys_block_offset(views, block_after_remainder_hdr)).to_be(remainder_block_hdr, 'neighbor backlink updated to remainder');
         expect(block_is_prev_free(views, block_after_remainder_hdr)).to_be(true, 'neighbor flags updated');
         expect(block_next_header_offset(views, original_block_hdr)).to_be(remainder_block_hdr, 'original block linked to remainder');
      });

      it('block_split where remainder is exactly minimum valid size', () => {
         const { views } = create_test_env(512);

         const original_block_hdr = 0;
         const request_payload_size = 60;
         const original_payload_size = request_payload_size + MINIMAL_BLOCK_HEADER_SIZE + BLOCK_PAYLOAD_MIN_SIZE;

         block_set_payload_size(views, original_block_hdr, original_payload_size);

         const remainder_block_hdr = block_split(views, original_block_hdr, request_payload_size);
         expect(block_get_payload_size(views, original_block_hdr)).to_be(request_payload_size, 'primary payload size');
         expect(block_get_payload_size(views, remainder_block_hdr)).to_be(BLOCK_PAYLOAD_MIN_SIZE, 'remainder is min size');
         expect(block_is_free(views, remainder_block_hdr)).to_be(true, 'remainder marked free');
      });

      /// #if IS_SAFETY_ENABLED
      it('block_split should throw if resulting remainder is too small (defensive, pre-checked by block_can_split)', () => {
         const { views } = create_test_env(512);

         const original_block_hdr = 0;
         const original_payload_size = MINIMAL_BLOCK_HEADER_SIZE + BLOCK_PAYLOAD_MIN_SIZE - 1 + 32;
         const request_payload_size = 32;

         block_set_payload_size(views, original_block_hdr, original_payload_size);

         expect(() => block_split(views, original_block_hdr, request_payload_size))
            .to_throw(/invalid remaining_payload_size/, 'safety check: split too small');
      });
      /// #endif

      it('block_absorb should merge next block into previous block', () => {
         const { views } = create_test_env(512);

         const prev_block_hdr = 0;
         const prev_payload_size = 60;

         block_set_payload_size(views, prev_block_hdr, prev_payload_size);
         block_set_free(views, prev_block_hdr);
         block_set_prev_used(views, prev_block_hdr);

         const block_to_absorb_hdr = block_next_header_offset(views, prev_block_hdr);
         const to_absorb_payload_size = 40;
         block_set_payload_size(views, block_to_absorb_hdr, to_absorb_payload_size);
         block_set_prev_phys_block_offset(views, block_to_absorb_hdr, prev_block_hdr);

         const after_absorbed_hdr = block_next_header_offset(views, block_to_absorb_hdr);
         block_set_payload_size(views, after_absorbed_hdr, 20);
         block_set_prev_phys_block_offset(views, after_absorbed_hdr, block_to_absorb_hdr);

         const result_block_hdr = block_absorb(views, prev_block_hdr, block_to_absorb_hdr);
         expect(result_block_hdr).to_be(prev_block_hdr, 'returned head matches');

         const expected_new_prev_payload_size = prev_payload_size + MINIMAL_BLOCK_HEADER_SIZE + to_absorb_payload_size;
         expect(block_get_payload_size(views, prev_block_hdr)).to_be(expected_new_prev_payload_size, 'merged payload size');
         expect(block_is_free(views, prev_block_hdr)).to_be(true, 'merged block remains free');
         expect(block_is_prev_free(views, prev_block_hdr)).to_be(false, 'flags preserved');
         expect(block_get_prev_phys_block_offset(views, after_absorbed_hdr)).to_be(prev_block_hdr, 'neighbor backlink updated to merged head');
         expect(block_next_header_offset(views, prev_block_hdr)).to_be(after_absorbed_hdr, 'boundary check after merge');
      });

      it('block_absorb where absorbed block is minimum payload size', () => {
         const { views } = create_test_env(512);

         const prev_block_hdr = 16;
         const prev_payload_size = 32;
         block_set_payload_size(views, prev_block_hdr, prev_payload_size);

         const block_to_absorb_hdr = block_next_header_offset(views, prev_block_hdr);
         const to_absorb_payload_size = BLOCK_PAYLOAD_MIN_SIZE;
         block_set_payload_size(views, block_to_absorb_hdr, to_absorb_payload_size);
         block_set_prev_phys_block_offset(views, block_to_absorb_hdr, prev_block_hdr);

         const after_absorbed_hdr = block_next_header_offset(views, block_to_absorb_hdr);
         block_set_payload_size(views, after_absorbed_hdr, 0);
         block_set_prev_phys_block_offset(views, after_absorbed_hdr, block_to_absorb_hdr);

         block_absorb(views, prev_block_hdr, block_to_absorb_hdr);
         const expected_new_payload_size = prev_payload_size + MINIMAL_BLOCK_HEADER_SIZE + to_absorb_payload_size;
         expect(block_get_payload_size(views, prev_block_hdr)).to_be(expected_new_payload_size, 'min-payload absorb check');
         expect(block_next_header_offset(views, prev_block_hdr)).to_be(after_absorbed_hdr, 'boundary check after min absorb');
      });
   });
});