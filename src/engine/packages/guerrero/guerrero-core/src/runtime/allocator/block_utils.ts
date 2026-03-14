'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/runtime/allocator/block_utils.ts
 */

import type { Pointer } from '@eldritch-engine/type-utils/guerrero/index';
import type { IMemoryViews } from '@eldritch-engine/type-utils/guerrero/views';

import {
   BLOCK_HEADER_FREE_BIT,
   BLOCK_HEADER_PREV_FREE_BIT,
   BLOCK_PAYLOAD_MIN_SIZE,
   OFFSET_NEXT_FREE,
   OFFSET_PREV_FREE,
   OFFSET_PREV_PHYS_BLOCK,
   OFFSET_SIZE,
   BLOCK_USER_PTR_TO_HEADER_OFFSET,
   MINIMAL_BLOCK_HEADER_SIZE,
   BLOCK_PAYLOAD_MAX_SIZE,
   MAX_UINT32,
   NULL_BLOCK_SENTINEL_OFFSET,
   BLOCK_HEADER_FULL_SIZE,
   FL_INDEX_COUNT,
   SL_INDEX_COUNT,
   STAT_OFFSET_PAYLOAD_BYTES_FREE,
   STAT_OFFSET_OVERHEAD_BYTES_FREE,
   STAT_OFFSET_NUM_FREE_BLOCKS_ACTIVE,
   STAT_OFFSET_TOTAL_BYTES_FREE,
   OFFSET_CONTROL_FL_BITMAP,
   OFFSET_CONTROL_SL_BITMAP,
   OFFSET_CONTROL_BLOCKS,
} from '@self/runtime/allocator/constants';

import { tlsf_ffs } from '@self/runtime/allocator/bit_utils';
import { mapping_insert, mapping_search } from '@self/runtime/allocator/mapping';

/** */
export function block_get_prev_phys_block_offset(
   views: IMemoryViews,
   //
   block_header_offset: Pointer
): Pointer {
   return views.u32[(block_header_offset + OFFSET_PREV_PHYS_BLOCK) >> 2]!;
}

/** */
export function block_set_prev_phys_block_offset(
   views: IMemoryViews,
   //
   block_header_offset: Pointer,
   prev_block_header_offset: Pointer
): void {
   views.u32[(block_header_offset + OFFSET_PREV_PHYS_BLOCK) >> 2] = prev_block_header_offset;
}

/** */
export function block_get_size_raw(
   views: IMemoryViews,
   //
   block_header_offset: Pointer
): number {
   return views.u32[(block_header_offset + OFFSET_SIZE) >> 2]!;
}

/** */
export function block_set_size_raw(
   views: IMemoryViews,
   //
   block_header_offset: Pointer,
   size_with_flags: number
): void {
   views.u32[(block_header_offset + OFFSET_SIZE) >> 2] = size_with_flags;
}

/** */
export function block_get_payload_size(
   views: IMemoryViews,
   //
   block_header_offset: Pointer
): number {
   return block_get_size_raw(views, block_header_offset) & ~(BLOCK_HEADER_FREE_BIT | BLOCK_HEADER_PREV_FREE_BIT);
}

/** */
export function block_set_payload_size(
   views: IMemoryViews,
   //
   block_header_offset: Pointer,
   new_payload_size: number
): void {
   const old_size_with_flags = block_get_size_raw(views, block_header_offset);
   const flags = old_size_with_flags & (BLOCK_HEADER_FREE_BIT | BLOCK_HEADER_PREV_FREE_BIT);

   block_set_size_raw(views, block_header_offset, new_payload_size | flags);
}

/** */
export function block_is_free(
   views: IMemoryViews,
   //
   block_header_offset: Pointer
): boolean {
   return (block_get_size_raw(views, block_header_offset) & BLOCK_HEADER_FREE_BIT) !== 0;
}

/** */
export function block_set_free(
   views: IMemoryViews,
   //
   block_header_offset: Pointer
): void {
   block_set_size_raw(views, block_header_offset, block_get_size_raw(views, block_header_offset) | BLOCK_HEADER_FREE_BIT);
}

/** */
export function block_set_used(
   views: IMemoryViews,
   //
   block_header_offset: Pointer
): void {
   block_set_size_raw(views, block_header_offset, block_get_size_raw(views, block_header_offset) & ~BLOCK_HEADER_FREE_BIT);
}

/** */
export function block_is_prev_free(
   views: IMemoryViews,
   //
   block_header_offset: Pointer
): boolean {
   return (block_get_size_raw(views, block_header_offset) & BLOCK_HEADER_PREV_FREE_BIT) !== 0;
}

/** */
export function block_set_prev_free(
   views: IMemoryViews,
   //
   block_header_offset: Pointer
): void {
   block_set_size_raw(views, block_header_offset, block_get_size_raw(views, block_header_offset) | BLOCK_HEADER_PREV_FREE_BIT);
}

/** */
export function block_set_prev_used(
   views: IMemoryViews,
   //
   block_header_offset: Pointer
): void {
   block_set_size_raw(views, block_header_offset, block_get_size_raw(views, block_header_offset) & ~BLOCK_HEADER_PREV_FREE_BIT);
}

/** */
export function block_get_next_free_offset(
   views: IMemoryViews,
   //
   block_header_offset: Pointer
): Pointer {
   const offset_val = views.u32[(block_header_offset + OFFSET_NEXT_FREE) >> 2]!;

   return offset_val === MAX_UINT32 ? NULL_BLOCK_SENTINEL_OFFSET : offset_val;
}

/** */
export function block_set_next_free_offset(
   views: IMemoryViews,
   //
   block_header_offset: Pointer,
   next_free_header_offset: Pointer
): void {
   const value_to_store = next_free_header_offset === NULL_BLOCK_SENTINEL_OFFSET ? MAX_UINT32 : next_free_header_offset;

   views.u32[(block_header_offset + OFFSET_NEXT_FREE) >> 2] = value_to_store;
}

/** */
export function block_get_prev_free_offset(
   views: IMemoryViews,
   //
   block_header_offset: Pointer
): Pointer {
   const offset_val = views.u32[(block_header_offset + OFFSET_PREV_FREE) >> 2]!;

   return offset_val === MAX_UINT32 ? NULL_BLOCK_SENTINEL_OFFSET : offset_val;
}

/** */
export function block_set_prev_free_offset(
   views: IMemoryViews,
   //
   block_header_offset: Pointer,
   prev_free_header_offset: Pointer
): void {
   const value_to_store = prev_free_header_offset === NULL_BLOCK_SENTINEL_OFFSET ? MAX_UINT32 : prev_free_header_offset;

   views.u32[(block_header_offset + OFFSET_PREV_FREE) >> 2] = value_to_store;
}

/** converts a user pointer (start of usable data area) to the block_header_offset (start of the conceptual block_header_t structure) */
export function block_header_from_user_ptr(
   user_ptr_offset: Pointer
): Pointer {
   return user_ptr_offset - BLOCK_USER_PTR_TO_HEADER_OFFSET;
}

/** converts a block_header_offset to a user pointer */
export function block_user_ptr_from_header(
   block_header_offset: Pointer
): Pointer {
   return block_header_offset + BLOCK_USER_PTR_TO_HEADER_OFFSET;
}

/** if this is the sentinel block at the end of a pool */
export function block_is_last(
   views: IMemoryViews,
   //
   block_header_offset: Pointer
): boolean {
   return block_get_payload_size(views, block_header_offset) === 0;
}

/**
 * assumes the current block is not the last
 * 
 * @returns the offset of the next physical block's header
 */
export function block_next_header_offset(
   views: IMemoryViews,
   //
   current_block_header_offset: Pointer
): Pointer {
   const payload_size = block_get_payload_size(views, current_block_header_offset);

   return current_block_header_offset + MINIMAL_BLOCK_HEADER_SIZE + payload_size;
}

/**
 * assumes `block_is_prev_free` is true for `current_block_header_offset`
 * 
 * @returns the offset of the previous physical block's header
 */
export function block_prev_header_offset(
   views: IMemoryViews,
   //
   current_block_header_offset: Pointer
): Pointer {
   /// #if IS_SAFETY_ENABLED
   if (!block_is_prev_free(views, current_block_header_offset)) {
      throw new Error('previous block must be free');
   }
   /// #endif

   return block_get_prev_phys_block_offset(views, current_block_header_offset);
}

/**
 * links a block to its next physical neighbor by setting the neighbor's `prev_phys_block` pointer
 * 
 * @returns the offset of the next block's header
 */
export function block_link_next(
   views: IMemoryViews,
   //
   current_block_header_offset: Pointer
): Pointer {
   const next_block_hdr_offset = block_next_header_offset(views, current_block_header_offset);

   block_set_prev_phys_block_offset(views, next_block_hdr_offset, current_block_header_offset);

   return next_block_hdr_offset;
}

/** marks a block as free and updates the next physical block's `prev_free` bit */
export function block_mark_as_free(
   views: IMemoryViews,
   //
   block_header_offset: Pointer
): void {
   const next_block_hdr_offset = block_link_next(views, block_header_offset);

   block_set_prev_free(views, next_block_hdr_offset);
   block_set_free(views, block_header_offset);
}

/** marks a block as used and updates the next physical block's `prev_free` bit (setting it to prev_used) */
export function block_mark_as_used(
   views: IMemoryViews,
   //
   block_header_offset: Pointer
): void {
   const next_block_hdr_offset = block_next_header_offset(views, block_header_offset);

   block_set_prev_used(views, next_block_hdr_offset);
   block_set_used(views, block_header_offset);
}

/** gets the payload size of a block from a user pointer. this is the size the user requested, not including header overhead */
export function block_get_size_from_user_ptr(
   views: IMemoryViews,
   //
   user_ptr_offset: Pointer
): number {
   const block_header_offset = block_header_from_user_ptr(user_ptr_offset);

   return block_get_payload_size(views, block_header_offset);
}

/** */
export function control_get_fl_bitmap(
   views: IMemoryViews,
   control_ptr: Pointer
): number {
   return views.u32[(control_ptr + OFFSET_CONTROL_FL_BITMAP) >> 2]!;
}

/** */
export function control_set_fl_bitmap(
   views: IMemoryViews,
   control_ptr: Pointer,
   val: number
): void {
   views.u32[(control_ptr + OFFSET_CONTROL_FL_BITMAP) >> 2] = val;
}

/** */
export function control_get_sl_bitmap(
   views: IMemoryViews,
   control_ptr: Pointer,
   fli: number
): number {
   return views.u32[(control_ptr + OFFSET_CONTROL_SL_BITMAP + (fli * 4)) >> 2]!;
}

/** */
export function control_set_sl_bitmap(
   views: IMemoryViews,
   control_ptr: Pointer,
   fli: number,
   val: number
): void {
   views.u32[(control_ptr + OFFSET_CONTROL_SL_BITMAP + (fli * 4)) >> 2] = val;
}

/** */
export function control_get_block_head(
   views: IMemoryViews,
   control_ptr: Pointer,
   fli: number,
   sli: number
): Pointer {
   const offset_val = views.u32[(control_ptr + OFFSET_CONTROL_BLOCKS + ((fli * SL_INDEX_COUNT + sli) * 4)) >> 2]!;

   return offset_val === MAX_UINT32
      ? NULL_BLOCK_SENTINEL_OFFSET
      : offset_val;
}

/** */
export function control_set_block_head(
   views: IMemoryViews,
   control_ptr: Pointer,
   fli: number,
   sli: number,
   val: Pointer
): void {
   const val_to_store = val === NULL_BLOCK_SENTINEL_OFFSET ? MAX_UINT32 : val;

   views.u32[(control_ptr + OFFSET_CONTROL_BLOCKS + ((fli * SL_INDEX_COUNT + sli) * 4)) >> 2] = val_to_store;
}


/** */
export function block_search_suitable(
   views: IMemoryViews,
   control_ptr: Pointer,
   //
   fli_in: number,
   sli_in: number
): {
   block_hdr_offset: Pointer,
   fli_out: number,
   sli_out: number;
} {
   let fl = fli_in;
   let sl = sli_in;

   let sl_map = control_get_sl_bitmap(views, control_ptr, fl) & (~0 << sl);

   if (sl_map === 0) {
      const fl_map = control_get_fl_bitmap(views, control_ptr) & (~0 << (fl + 1));

      if (fl_map === 0) {
         return {
            block_hdr_offset: NULL_BLOCK_SENTINEL_OFFSET,
            fli_out: fl,
            sli_out: sl
         };
      }

      fl = tlsf_ffs(fl_map);
      sl_map = control_get_sl_bitmap(views, control_ptr, fl);
   }

   /// #if IS_SAFETY_ENABLED
   if (sl_map === 0) {
      const fl_map = control_get_fl_bitmap(views, control_ptr);

      throw new Error(`consistency error: sl_map is zero for fl_index ${fl} which should be active in fl_bitmap (${fl_map.toString(2)})`);
   }
   /// #endif

   sl = tlsf_ffs(sl_map);

   return {
      block_hdr_offset: control_get_block_head(views, control_ptr, fl, sl),
      fli_out: fl,
      sli_out: sl
   };
}

/** */
export function block_remove_free(
   views: IMemoryViews,
   control_ptr: Pointer,
   //
   block_hdr_offset: Pointer,
   fl: number,
   sl: number
): void {
   const prev_free_hdr_offset = block_get_prev_free_offset(views, block_hdr_offset);
   const next_free_hdr_offset = block_get_next_free_offset(views, block_hdr_offset);

   if (next_free_hdr_offset !== NULL_BLOCK_SENTINEL_OFFSET) {
      block_set_prev_free_offset(views, next_free_hdr_offset, prev_free_hdr_offset);
   }

   if (prev_free_hdr_offset !== NULL_BLOCK_SENTINEL_OFFSET) {
      block_set_next_free_offset(views, prev_free_hdr_offset, next_free_hdr_offset);
   }

   if (control_get_block_head(views, control_ptr, fl, sl) === block_hdr_offset) {
      control_set_block_head(views, control_ptr, fl, sl, next_free_hdr_offset);

      if (next_free_hdr_offset === NULL_BLOCK_SENTINEL_OFFSET) {
         let sl_map = control_get_sl_bitmap(views, control_ptr, fl);
         sl_map &= ~(1 << sl);
         control_set_sl_bitmap(views, control_ptr, fl, sl_map);

         if (sl_map === 0) {
            let fl_map = control_get_fl_bitmap(views, control_ptr);
            fl_map &= ~(1 << fl);
            control_set_fl_bitmap(views, control_ptr, fl_map);
         }
      }
   }
}

/** */
export function block_insert_free(
   views: IMemoryViews,
   control_ptr: Pointer,
   //
   block_hdr_offset: Pointer,
   fl: number,
   sl: number
): void {
   const current_head_hdr_offset = control_get_block_head(views, control_ptr, fl, sl);

   block_set_next_free_offset(views, block_hdr_offset, current_head_hdr_offset);
   block_set_prev_free_offset(views, block_hdr_offset, NULL_BLOCK_SENTINEL_OFFSET);

   if (current_head_hdr_offset !== NULL_BLOCK_SENTINEL_OFFSET) {
      block_set_prev_free_offset(views, current_head_hdr_offset, block_hdr_offset);
   }

   control_set_block_head(views, control_ptr, fl, sl, block_hdr_offset);

   let fl_map = control_get_fl_bitmap(views, control_ptr);
   fl_map |= (1 << fl);
   control_set_fl_bitmap(views, control_ptr, fl_map);

   let sl_map = control_get_sl_bitmap(views, control_ptr, fl);
   sl_map |= (1 << sl);
   control_set_sl_bitmap(views, control_ptr, fl, sl_map);
}

/** */
export function block_remove(
   views: IMemoryViews,
   control_ptr: Pointer,
   stats_offset: Pointer | undefined,
   //
   block_hdr_offset: Pointer
): void {
   const payload_size = block_get_payload_size(views, block_hdr_offset);
   const { fli, sli } = mapping_insert(payload_size);

   block_remove_free(
      views,
      control_ptr,
      //
      block_hdr_offset,
      fli,
      sli
   );

   /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
   if (stats_offset != null) {
      const current_payload_free = views.u32[(stats_offset + STAT_OFFSET_PAYLOAD_BYTES_FREE) >> 2]!;
      const current_overhead_free = views.u32[(stats_offset + STAT_OFFSET_OVERHEAD_BYTES_FREE) >> 2]!;
      const current_active_free = views.u32[(stats_offset + STAT_OFFSET_NUM_FREE_BLOCKS_ACTIVE) >> 2]!;

      views.u32[(stats_offset + STAT_OFFSET_PAYLOAD_BYTES_FREE) >> 2] = current_payload_free - payload_size;
      views.u32[(stats_offset + STAT_OFFSET_OVERHEAD_BYTES_FREE) >> 2] = current_overhead_free - BLOCK_HEADER_FULL_SIZE;
      views.u32[(stats_offset + STAT_OFFSET_NUM_FREE_BLOCKS_ACTIVE) >> 2] = current_active_free - 1;
      views.u32[(stats_offset + STAT_OFFSET_TOTAL_BYTES_FREE) >> 2]! -= (payload_size + BLOCK_HEADER_FULL_SIZE);
   }
   /// #endif
}

/** */
export function block_insert(
   views: IMemoryViews,
   control_ptr: Pointer,
   stats_offset: Pointer | undefined,
   //
   block_hdr_offset: Pointer
): void {
   const payload_size = block_get_payload_size(views, block_hdr_offset);
   const { fli, sli } = mapping_insert(payload_size);

   block_insert_free(
      views,
      control_ptr,
      //
      block_hdr_offset,
      fli,
      sli
   );

   /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
   if (stats_offset != null) {
      const current_payload_free = views.u32[(stats_offset + STAT_OFFSET_PAYLOAD_BYTES_FREE) >> 2]!;
      const current_overhead_free = views.u32[(stats_offset + STAT_OFFSET_OVERHEAD_BYTES_FREE) >> 2]!;
      const current_active_free = views.u32[(stats_offset + STAT_OFFSET_NUM_FREE_BLOCKS_ACTIVE) >> 2]!;
      const current_total_free = views.u32[(stats_offset + STAT_OFFSET_TOTAL_BYTES_FREE) >> 2]!;

      views.u32[(stats_offset + STAT_OFFSET_PAYLOAD_BYTES_FREE) >> 2] = current_payload_free + payload_size;
      views.u32[(stats_offset + STAT_OFFSET_OVERHEAD_BYTES_FREE) >> 2] = current_overhead_free + BLOCK_HEADER_FULL_SIZE;
      views.u32[(stats_offset + STAT_OFFSET_NUM_FREE_BLOCKS_ACTIVE) >> 2] = current_active_free + 1;
      views.u32[(stats_offset + STAT_OFFSET_TOTAL_BYTES_FREE) >> 2] = current_total_free + (payload_size + BLOCK_HEADER_FULL_SIZE);
   }
   /// #endif
}

/** */
export function block_merge_prev(
   views: IMemoryViews,
   control_ptr: Pointer,
   stats_offset: Pointer | undefined,
   //
   current_block_hdr_offset: Pointer
): Pointer {
   if (block_is_prev_free(views, current_block_hdr_offset)) {
      const prev_block_hdr_offset = block_prev_header_offset(views, current_block_hdr_offset);

      block_remove(
         views,
         control_ptr,
         stats_offset,
         //
         prev_block_hdr_offset
      );

      return block_absorb(views, prev_block_hdr_offset, current_block_hdr_offset);
   }

   return current_block_hdr_offset;
}

/** */
export function block_merge_next(
   views: IMemoryViews,
   control_ptr: Pointer,
   stats_offset: Pointer | undefined,
   //
   region_end_offset_in_buffer: Pointer,
   //
   current_block_hdr_offset: Pointer
): Pointer {
   const next_block_hdr_offset = block_next_header_offset(views, current_block_hdr_offset);

   if (next_block_hdr_offset >= region_end_offset_in_buffer) {
      return current_block_hdr_offset;
   }

   if (block_is_last(views, next_block_hdr_offset)) {
      return current_block_hdr_offset;
   }

   if (block_is_free(views, next_block_hdr_offset)) {
      block_remove(
         views,
         control_ptr,
         stats_offset,
         //
         next_block_hdr_offset
      );

      return block_absorb(views, current_block_hdr_offset, next_block_hdr_offset);
   }

   return current_block_hdr_offset;
}

/** */
export function block_trim_free(
   views: IMemoryViews,
   control_ptr: Pointer,
   stats_offset: Pointer | undefined,
   //
   block_to_trim_hdr_offset: Pointer,
   requested_payload_size: number
): void {
   /// #if IS_SAFETY_ENABLED
   if (!block_is_free(views, block_to_trim_hdr_offset)) {
      throw new Error(`!!! block_trim_free called on a non-free block (header=${block_to_trim_hdr_offset}), consistency error!!!`);
   }
   /// #endif

   if (block_can_split(views, block_to_trim_hdr_offset, requested_payload_size)) {
      const original_payload_size = block_get_payload_size(views, block_to_trim_hdr_offset);
      const { fli: original_fli, sli: original_sli } = mapping_insert(original_payload_size);

      block_remove_free(
         views,
         control_ptr,
         //
         block_to_trim_hdr_offset,
         original_fli,
         original_sli
      );

      /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
      if (stats_offset != null) {
         const current_payload_free = views.u32[(stats_offset + STAT_OFFSET_PAYLOAD_BYTES_FREE) >> 2]!;
         const current_overhead_free = views.u32[(stats_offset + STAT_OFFSET_OVERHEAD_BYTES_FREE) >> 2]!;
         const current_active_free = views.u32[(stats_offset + STAT_OFFSET_NUM_FREE_BLOCKS_ACTIVE) >> 2]!;
         const current_total_free = views.u32[(stats_offset + STAT_OFFSET_TOTAL_BYTES_FREE) >> 2]!;

         views.u32[(stats_offset + STAT_OFFSET_PAYLOAD_BYTES_FREE) >> 2] = current_payload_free - original_payload_size;
         views.u32[(stats_offset + STAT_OFFSET_OVERHEAD_BYTES_FREE) >> 2] = current_overhead_free - BLOCK_HEADER_FULL_SIZE;
         views.u32[(stats_offset + STAT_OFFSET_NUM_FREE_BLOCKS_ACTIVE) >> 2] = current_active_free - 1;
         views.u32[(stats_offset + STAT_OFFSET_TOTAL_BYTES_FREE) >> 2] = current_total_free - (original_payload_size + BLOCK_HEADER_FULL_SIZE);
      }
      /// #endif

      const remaining_block_hdr_offset = block_split(views, block_to_trim_hdr_offset, requested_payload_size);

      block_insert(
         views,
         control_ptr,
         stats_offset,
         //
         block_to_trim_hdr_offset
      );

      block_insert(
         views,
         control_ptr,
         stats_offset,
         //
         remaining_block_hdr_offset
      );
   }
}

/** */
export function block_trim_used(
   views: IMemoryViews,
   control_ptr: Pointer,
   stats_offset: Pointer | undefined,
   //
   region_end_offset_in_buffer: Pointer,
   //
   block_to_trim_hdr_offset: Pointer,
   requested_payload_size: number
): void {
   /// #if IS_SAFETY_ENABLED
   if (block_is_free(views, block_to_trim_hdr_offset)) {
      throw new Error(`!!! block_trim_used called on a free block (header=${block_to_trim_hdr_offset}), consistency error!!!`);
   }
   /// #endif

   if (block_can_split(views, block_to_trim_hdr_offset, requested_payload_size)) {
      let remaining_block_hdr_offset = block_split(views, block_to_trim_hdr_offset, requested_payload_size);

      remaining_block_hdr_offset = block_merge_next(
         views,
         control_ptr,
         stats_offset,
         //
         region_end_offset_in_buffer,
         //
         remaining_block_hdr_offset
      );

      block_insert(
         views,
         control_ptr,
         stats_offset,
         //
         remaining_block_hdr_offset
      );
   }
}

/** */
export function block_locate_free(
   views: IMemoryViews,
   control_ptr: Pointer,
   stats_offset: Pointer | undefined,
   //
   requested_payload_size: number
): Pointer {
   const mapping = mapping_search(requested_payload_size);

   let fl = mapping.fli;
   let sl = mapping.sli;

   if (fl >= FL_INDEX_COUNT) {
      return NULL_BLOCK_SENTINEL_OFFSET;
   }

   if (sl >= SL_INDEX_COUNT) {
      fl++; sl = 0;

      if (fl >= FL_INDEX_COUNT) {
         return NULL_BLOCK_SENTINEL_OFFSET;
      }
   }

   const search_result = block_search_suitable(views, control_ptr, fl, sl);
   const found_block_hdr_offset = search_result.block_hdr_offset;

   if (found_block_hdr_offset !== NULL_BLOCK_SENTINEL_OFFSET) {
      /// #if IS_SAFETY_ENABLED
      if (block_get_payload_size(views, found_block_hdr_offset) < requested_payload_size) {
         throw new Error(`!!! located block is smaller than requested. found=${block_get_payload_size(views, found_block_hdr_offset)}, requested_payload_size=${requested_payload_size}, consistency error!!!`);
      }
      /// #endif

      block_remove(
         views,
         control_ptr,
         stats_offset,
         //
         found_block_hdr_offset
      );

      return found_block_hdr_offset;
   }

   return NULL_BLOCK_SENTINEL_OFFSET;
}

/** */
export function block_prepare_used(
   views: IMemoryViews,
   control_ptr: Pointer,
   stats_offset: Pointer | undefined,
   //
   region_end_offset_in_buffer: Pointer,
   //
   block_hdr_offset: Pointer,
   requested_payload_size: number
): Pointer {
   /// #if IS_SAFETY_ENABLED
   if (
      block_hdr_offset === NULL_BLOCK_SENTINEL_OFFSET
      || requested_payload_size === 0
   ) {
      throw new Error('invalid input to block_prepare_used');
   }
   /// #endif

   if (block_can_split(views, block_hdr_offset, requested_payload_size)) {
      const remaining_block_hdr_offset = block_split(views, block_hdr_offset, requested_payload_size);

      block_set_prev_used(views, remaining_block_hdr_offset);

      const merged_remainder_hdr = block_merge_next(
         views,
         control_ptr,
         stats_offset,
         //
         region_end_offset_in_buffer,
         //
         remaining_block_hdr_offset
      );

      block_insert(
         views,
         control_ptr,
         stats_offset,
         //
         merged_remainder_hdr
      );
   }

   block_mark_as_used(views, block_hdr_offset);

   return block_user_ptr_from_header(block_hdr_offset);
}

/**
 * checks if a block can be split to accommodate a request of `size` bytes for the first part's payload
 * 
 * the remaining part must be large enough to be a valid block (i.e., hold its own full header)
 */
export function block_can_split(
   views: IMemoryViews,
   //
   block_header_offset: Pointer,
   request_payload_size: number
): boolean {
   const current_payload_size = block_get_payload_size(views, block_header_offset);

   return current_payload_size >= MINIMAL_BLOCK_HEADER_SIZE + BLOCK_PAYLOAD_MIN_SIZE + request_payload_size;
}

/** */
export function block_split(
   views: IMemoryViews,
   //
   original_block_header_offset: Pointer,
   request_payload_size: number,
): Pointer {
   const original_payload_size = block_get_payload_size(views, original_block_header_offset);
   const original_block_is_free = block_is_free(views, original_block_header_offset);

   const remaining_block_header_offset = original_block_header_offset + MINIMAL_BLOCK_HEADER_SIZE + request_payload_size;
   const remaining_payload_size = original_payload_size - request_payload_size - MINIMAL_BLOCK_HEADER_SIZE;

   /// #if IS_SAFETY_ENABLED
   if (remaining_payload_size < BLOCK_PAYLOAD_MIN_SIZE) {
      throw new Error(`invalid remaining_payload_size: ${remaining_payload_size}. must be >= ${BLOCK_PAYLOAD_MIN_SIZE}. this should be caught by block_can_split`);
   }
   /// #endif

   block_set_payload_size(views, remaining_block_header_offset, remaining_payload_size);

   if (original_block_is_free) {
      block_set_prev_free(views, remaining_block_header_offset);
   } else {
      block_set_prev_used(views, remaining_block_header_offset);
   }

   block_set_payload_size(views, original_block_header_offset, request_payload_size);
   block_mark_as_free(views, remaining_block_header_offset);

   return remaining_block_header_offset;
}

/** */
export function block_absorb(
   views: IMemoryViews,
   //
   prev_block_header_offset: Pointer,
   block_to_absorb_header_offset: Pointer,
): Pointer {
   const prev_payload_size = block_get_payload_size(views, prev_block_header_offset);
   const to_absorb_payload_size = block_get_payload_size(views, block_to_absorb_header_offset);
   const new_prev_payload_size = prev_payload_size + MINIMAL_BLOCK_HEADER_SIZE + to_absorb_payload_size;

   block_set_payload_size(views, prev_block_header_offset, new_prev_payload_size);
   const next_block = block_link_next(views, prev_block_header_offset);

   if (block_is_free(views, prev_block_header_offset)) {
      block_set_prev_free(views, next_block);
   } else {
      block_set_prev_used(views, next_block);
   }

   return prev_block_header_offset;
}

/**
 * rounds a value up to the next multiple of alignment
 * 
 * alignment must be a power of two
 *
 * @param value - the value to align
 * @param alignment - the alignment value (must be a power of two and non-zero)
 * 
 * @throws if alignment is not a power of two or is zero
 */
export function align_up(
   val: number,
   align: number
): number {
   /// #if IS_SAFETY_ENABLED
   if (
      (align & (align - 1)) !== 0
      || align === 0
   ) {
      throw new Error('alignment must be a power of two and non-zero');
   }
   /// #endif

   return (val + (align - 1)) & ~(align - 1);
}

/** */
export function align_down(
   val: number,
   align: number
): number {
   /// #if IS_SAFETY_ENABLED
   if (
      (align & (align - 1)) !== 0
      || align === 0
   ) {
      throw new Error('alignment must be a power of two and non-zero');
   }
   /// #endif

   return val - (val & (align - 1));
}

/** */
export function align_ptr(
   ptr_offset: Pointer,
   align: number
): Pointer {
   /// #if IS_SAFETY_ENABLED
   if (
      (align & (align - 1)) !== 0
      || align === 0
   ) {
      throw new Error('alignment must be a power of two and non-zero');
   }
   /// #endif

   return (ptr_offset + (align - 1)) & ~(align - 1);
}

/**
 * adjusts a requested size to be aligned and meet minimum block payload size
 * 
 * @returns 0 if the size is invalid or too large
 */
export function adjust_request_size(
   size: number,
   align: number
): number {
   if (size === 0) {
      return 0;
   }

   let aligned_size = 0;

   if (size > 0) {
      aligned_size = align_up(size, align);
   }

   if (aligned_size >= BLOCK_PAYLOAD_MAX_SIZE) {
      return 0;
   }

   return Math.max(aligned_size, BLOCK_PAYLOAD_MIN_SIZE);
}