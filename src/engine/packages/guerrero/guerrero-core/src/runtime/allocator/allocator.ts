'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/runtime/allocator/allocator.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { IView, IViewConstructor, Pointer, IAllocator } from '@eldritch-engine/type-utils/guerrero/index';
import { get_memory_views, type IMemoryViews } from '@eldritch-engine/type-utils/guerrero/views';

import {
   ALIGN_SIZE,
   BLOCK_PAYLOAD_MIN_SIZE,
   BLOCK_PAYLOAD_MAX_SIZE,
   MINIMAL_BLOCK_HEADER_SIZE,
   BLOCK_HEADER_FULL_SIZE,
   NULL_BLOCK_SENTINEL_OFFSET,
   NULLPTR,
   FL_INDEX_COUNT,
   SL_INDEX_COUNT,
   BLOCK_USER_PTR_TO_HEADER_OFFSET,
   STATS_STRUCT_SIZE,
   STAT_OFFSET_POOL_TOTAL_BYTES,
   STAT_OFFSET_POOL_OVERHEAD_BYTES,
   STAT_OFFSET_TOTAL_ALLOCATE_CALLS,
   STAT_OFFSET_FAILED_ALLOCATE_CALLS,
   STAT_OFFSET_SUCCESSFUL_ALLOCATE_CALLS,
   STAT_OFFSET_NUM_ALLOCATIONS_ACTIVE,
   STAT_OFFSET_PAYLOAD_BYTES_IN_USE,
   STAT_OFFSET_OVERHEAD_BYTES_IN_USE,
   STAT_OFFSET_TOTAL_BYTES_IN_USE,
   STAT_OFFSET_TOTAL_BYTES_FREE,
   STAT_OFFSET_PAYLOAD_BYTES_FREE,
   STAT_OFFSET_OVERHEAD_BYTES_FREE,
   STAT_OFFSET_PEAK_PAYLOAD_BYTES_IN_USE,
   STAT_OFFSET_PEAK_NUM_ALLOCATIONS,
   STAT_OFFSET_TOTAL_FREE_CALLS,
   STAT_OFFSET_SUCCESSFUL_FREE_CALLS,
   STAT_OFFSET_TOTAL_REALLOCATE_CALLS,
   ALLOCATOR_LOCK_SIZE,
   STAT_OFFSET_NUM_FREE_BLOCKS_ACTIVE,
   CONTROL_BLOCK_SIZE,
   MAX_UINT32,
} from '@self/runtime/allocator/constants';

import {
   block_get_payload_size,
   block_set_payload_size,
   block_is_free,
   block_set_free,
   block_set_used,
   block_set_prev_free,
   block_set_prev_used,
   block_header_from_user_ptr,
   block_is_last,
   block_next_header_offset,
   block_link_next,
   block_mark_as_free,
   adjust_request_size,
   align_down,
   block_can_split,
   block_absorb,
   block_set_prev_phys_block_offset,
   block_get_size_from_user_ptr,
   block_insert,
   block_prepare_used,
   block_locate_free,
   block_merge_prev,
   block_merge_next,
   block_trim_used,
   block_remove,
   block_user_ptr_from_header,
   align_up,
   control_set_fl_bitmap,
   control_set_block_head,
} from '@self/runtime/allocator/block_utils';

import type { TlsfStatistics, TlsfWalker } from '@self/runtime/allocator/types';
import type { AllocationRegistry } from '@self/runtime/allocator/registry';

/** */
export class TlsfAllocator implements IAllocator {
   readonly buffer: ArrayBufferLike;

   readonly view: DataView;
   readonly views: IMemoryViews;

   readonly region_start_offset_in_buffer: Pointer;
   readonly region_size_bytes: number;
   readonly region_end_offset_in_buffer: Pointer;

   readonly z_$control_offset: Pointer;
   readonly z_$lock_view?: Int32Array;

   z_$view_pool = new Map<IViewConstructor, IView[]>();

   /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
   readonly z_$stats_offset: Pointer;
   /// #endif

   // TODO: put this under TLSF_STATS?
   /// #if IS_SAFETY_ENABLED
   readonly allocation_registry?: AllocationRegistry;
   /// #endif

   /**
    * initializes a new two-level segregated fit (tlsf) memory allocator within a given region of a buffer
    *
    * @param pool_buffer the `ArrayBufferLike` to use for the memory pool
    * @param pool_buffer_offset the byte offset within `pool_buffer` where the pool's managed region should start. defaults to 0
    * @param pool_size_bytes the size of the pool in bytes, starting from `pool_buffer_offset`. if `undefined`, the allocator will use the remainder of the buffer (`pool_buffer.byteLength - pool_buffer_offset`)
    * @param allocation_registry a registry to track allocation ownership and hierarchy. this parameter is only available if `SAFETY` is enabled during compilation
    *
    * @throws if the effective pool size is too small to accommodate the minimum tlsf overhead and at least one minimal block, or if the specified region is out of bounds of the host buffer
    */
   constructor(
      pool_buffer: ArrayBufferLike,
      pool_buffer_offset: Pointer = 0,
      pool_size_bytes?: number,
      /// #if IS_SAFETY_ENABLED
      allocation_registry?: AllocationRegistry
      /// #endif
   ) {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      this.buffer = pool_buffer;
      this.view = new DataView(pool_buffer);
      this.views = get_memory_views(pool_buffer);

      let effective_pool_size = pool_size_bytes ?? (this.buffer.byteLength - pool_buffer_offset);
      const tlsf_internal_pool_overhead = MINIMAL_BLOCK_HEADER_SIZE + BLOCK_HEADER_FULL_SIZE;

      /// #if IS_SAFETY_ENABLED
      if (effective_pool_size <= tlsf_internal_pool_overhead + CONTROL_BLOCK_SIZE) {
         throw new Error(`pool size ${effective_pool_size} bytes is too small. must be at least ${tlsf_internal_pool_overhead + CONTROL_BLOCK_SIZE + BLOCK_PAYLOAD_MIN_SIZE}`);
      }
      /// #endif

      /// #if IS_SAFETY_ENABLED
      if (
         pool_buffer_offset < 0
         || pool_buffer_offset + effective_pool_size > this.buffer.byteLength
      ) {
         throw new Error(`pool region [${pool_buffer_offset} - ${pool_buffer_offset + effective_pool_size}) is out of bounds for the provided buffer (length ${this.buffer.byteLength})`);
      }
      /// #endif

      let current_offset = pool_buffer_offset;
      let lock_overhead = 0;

      /// #if RUNTIME_GUERRERO_ALLOCATOR_ATOMIC
      /// #if IS_SAFETY_ENABLED
      if (pool_buffer_offset % 4 !== 0) {
         throw new Error(`atomic allocator requires 4-byte aligned pool_buffer_offset, got ${pool_buffer_offset}`);
      }
      /// #endif

      this.z_$lock_view = new Int32Array(pool_buffer, pool_buffer_offset, 1);
      Atomics.store(this.z_$lock_view, 0, 0);

      lock_overhead = ALLOCATOR_LOCK_SIZE;
      current_offset += lock_overhead;
      /// #endif

      let stats_overhead_adjusted = 0;

      /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
      const aligned_stats_size = align_up(STATS_STRUCT_SIZE, ALIGN_SIZE);
      this.z_$stats_offset = current_offset;

      current_offset += aligned_stats_size;
      stats_overhead_adjusted = aligned_stats_size;

      this.views.u8.fill(0, this.z_$stats_offset, this.z_$stats_offset + STATS_STRUCT_SIZE);
      this.views.u32[(this.z_$stats_offset + STAT_OFFSET_POOL_TOTAL_BYTES) >> 2] = effective_pool_size;
      this.views.u32[(this.z_$stats_offset + STAT_OFFSET_POOL_OVERHEAD_BYTES) >> 2] = tlsf_internal_pool_overhead + CONTROL_BLOCK_SIZE;
      /// #endif

      const aligned_control_size = align_up(CONTROL_BLOCK_SIZE, ALIGN_SIZE);
      this.z_$control_offset = current_offset;
      current_offset += aligned_control_size;

      control_set_fl_bitmap(this.views, this.z_$control_offset, 0);

      const control_bytes_to_clear = CONTROL_BLOCK_SIZE - 4;
      this.views.u8.fill(0, this.z_$control_offset + 4, this.z_$control_offset + 4 + control_bytes_to_clear);

      for (let i = 0; i < FL_INDEX_COUNT; i++) {
         for (let j = 0; j < SL_INDEX_COUNT; j++) {
            control_set_block_head(this.views, this.z_$control_offset, i, j, MAX_UINT32);
         }
      }

      this.region_start_offset_in_buffer = pool_buffer_offset;
      this.region_size_bytes = effective_pool_size;
      this.region_end_offset_in_buffer = pool_buffer_offset + effective_pool_size;

      current_offset = align_up(current_offset, ALIGN_SIZE);

      const initial_block_offset = current_offset;

      const used_overhead = current_offset - pool_buffer_offset;
      const initial_block_payload_unaligned = effective_pool_size - used_overhead - tlsf_internal_pool_overhead;

      let initial_block_payload_size = align_down(initial_block_payload_unaligned, ALIGN_SIZE);

      if (initial_block_payload_size > BLOCK_PAYLOAD_MAX_SIZE) {
         logger.trace(`calculated initial block payload size ${initial_block_payload_size} (from pool region size ${effective_pool_size}) exceeds BLOCK_PAYLOAD_MAX_SIZE ${BLOCK_PAYLOAD_MAX_SIZE}. this pool might not utilize its full size effectively for single large allocations`);

         initial_block_payload_size = BLOCK_PAYLOAD_MAX_SIZE;
      }

      /// #if IS_SAFETY_ENABLED
      if (initial_block_payload_size < BLOCK_PAYLOAD_MIN_SIZE) {
         throw new Error(`effective pool payload size ${initial_block_payload_size} (from pool region size ${effective_pool_size} minus overhead ${used_overhead}) is less than minimum ${BLOCK_PAYLOAD_MIN_SIZE} after alignment and overhead`);
      }
      /// #endif

      /// #if IS_SAFETY_ENABLED
      this.allocation_registry = allocation_registry;
      this.allocation_registry?.clear();
      /// #endif

      block_set_payload_size(this.views, initial_block_offset, initial_block_payload_size);
      block_set_free(this.views, initial_block_offset);
      block_set_prev_used(this.views, initial_block_offset);
      block_set_prev_phys_block_offset(this.views, initial_block_offset, initial_block_offset);
      block_insert(this.views, this.z_$control_offset, undefined, initial_block_offset);

      const sentinel_hdr_offset = block_link_next(this.views, initial_block_offset);
      block_set_payload_size(this.views, sentinel_hdr_offset, 0);
      block_set_used(this.views, sentinel_hdr_offset);
      block_set_prev_free(this.views, sentinel_hdr_offset);

      /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
      this.views.u32[(this.z_$stats_offset + STAT_OFFSET_PAYLOAD_BYTES_FREE) >> 2] = initial_block_payload_size;
      this.views.u32[(this.z_$stats_offset + STAT_OFFSET_OVERHEAD_BYTES_FREE) >> 2] = BLOCK_HEADER_FULL_SIZE;
      this.views.u32[(this.z_$stats_offset + STAT_OFFSET_TOTAL_BYTES_FREE) >> 2] = initial_block_payload_size + BLOCK_HEADER_FULL_SIZE;
      this.views.u32[(this.z_$stats_offset + STAT_OFFSET_NUM_FREE_BLOCKS_ACTIVE) >> 2] = 1;
      /// #endif

      logger.trace(`initialized tlsf allocator. region: [${pool_buffer_offset}-${pool_buffer_offset + effective_pool_size}). initial free block=${initial_block_payload_size} bytes`);
   }

   create<T extends IView>(
      ctor: new (...args: unknown[]) => T,
      ...args: unknown[]
   ): T {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      const view_ctor = ctor as IViewConstructor<T>;
      const size = view_ctor.z_$schema.total_size;

      logger.trace(`CREATE instance of '${view_ctor.name}' (size=${size} bytes)`);

      const ptr = this.allocate(size, view_ctor);

      let pool = this.z_$view_pool.get(view_ctor);

      if (
         pool
         && pool.length > 0
      ) {
         const reused_view = pool.pop() as T;

         reused_view.z_$byte_offset = ptr;
         reused_view.z_$copy_from?.(undefined);

         if (
            'z_$initialize_defaults' in reused_view
            && typeof reused_view.z_$initialize_defaults === 'function'
         ) {
            reused_view.z_$initialize_defaults();
         }

         return reused_view;
      }

      return new view_ctor(
         this.buffer,
         ptr,
         this,
         //
         undefined,
         undefined,
         //
         true,
         //
         ...args
      );
   }

   destroy<T extends IView>(view: T): void {
      view.free?.();

      this.free(view.z_$byte_offset);

      const ctor = view.constructor as IViewConstructor;

      let pool = this.z_$view_pool.get(ctor);

      if (!pool) {
         pool = [];

         this.z_$view_pool.set(ctor, pool);
      }

      pool.push(view);
   }

   /**
    * retrieves the usable payload size of a given allocation
    *
    * @param user_ptr - a pointer (offset) to the user data area, returned by a previous allocation
    * 
    * @returns the size of the allocated payload in bytes, or 0 if the pointer is invalid
    */
   get_allocation_size(
      user_ptr: Pointer
   ): number {
      if (user_ptr === NULLPTR) {
         return 0;
      }

      return block_get_size_from_user_ptr(this.views, user_ptr);
   }

   /// #if IS_SAFETY_ENABLED
   /**
    * **this method is only available if IS_SAFETY_ENABLED is enabled during compilation**
    *
    * checks if a given pointer and size describe a valid, active memory range within the allocator's pool
    *
    * @param user_ptr - the starting pointer (offset) of the memory range
    * @param size - the size of the memory range in bytes
    *
    * @returns if the entire range (`user_ptr`, `user_ptr + size`) is contained within a single, active allocation
    */
   is_valid_memory_range(
      user_ptr: Pointer,
      size: number
   ): boolean {
      if (user_ptr === NULLPTR) {
         return size === 0;
      }

      if (user_ptr % ALIGN_SIZE !== 0) {
         return false;
      }

      if (
         user_ptr < this.region_start_offset_in_buffer + BLOCK_USER_PTR_TO_HEADER_OFFSET
         || user_ptr >= this.region_end_offset_in_buffer
      ) {
         return false;
      }

      /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
      const stats_end = this.z_$stats_offset + STATS_STRUCT_SIZE;

      if (user_ptr < stats_end) {
         return false;
      }
      /// #endif

      /// #if RUNTIME_GUERRERO_ALLOCATOR_ATOMIC
      if (user_ptr < this.region_start_offset_in_buffer + ALLOCATOR_LOCK_SIZE) {
         return false;
      }
      /// #endif

      const control_end = this.z_$control_offset + align_up(CONTROL_BLOCK_SIZE, ALIGN_SIZE);
      if (user_ptr < control_end) {
         return false;
      }

      const block_hdr_offset = block_header_from_user_ptr(user_ptr);

      if (
         block_hdr_offset < this.region_start_offset_in_buffer
         || block_hdr_offset >= this.region_end_offset_in_buffer
      ) {
         return false;
      }

      if (block_is_free(this.views, block_hdr_offset)) {
         return false;
      }

      const actual_payload_size = block_get_payload_size(this.views, block_hdr_offset);

      if (size > actual_payload_size) {
         return false;
      }

      return true;
   }
   /// #endif

   /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
   /**
    * **this method is only available if tlsf stats are enabled during compilation**
    * 
    * retrieves a read-only snapshot of the current allocator statistics
    */
   get_statistics(): Readonly<TlsfStatistics> {
      /// #if RUNTIME_GUERRERO_ALLOCATOR_ATOMIC
      this.z_$acquire_lock();
      /// #endif

      try {
         const s = this.z_$stats_offset;
         const v = this.views;

         return {
            pool_total_bytes: v.u32[(s + STAT_OFFSET_POOL_TOTAL_BYTES) >> 2]!,
            pool_overhead_bytes: v.u32[(s + STAT_OFFSET_POOL_OVERHEAD_BYTES) >> 2]!,
            payload_bytes_in_use: v.u32[(s + STAT_OFFSET_PAYLOAD_BYTES_IN_USE) >> 2]!,
            overhead_bytes_in_use: v.u32[(s + STAT_OFFSET_OVERHEAD_BYTES_IN_USE) >> 2]!,
            total_bytes_in_use: v.u32[(s + STAT_OFFSET_TOTAL_BYTES_IN_USE) >> 2]!,
            payload_bytes_free: v.u32[(s + STAT_OFFSET_PAYLOAD_BYTES_FREE) >> 2]!,
            overhead_bytes_free: v.u32[(s + STAT_OFFSET_OVERHEAD_BYTES_FREE) >> 2]!,
            total_bytes_free: v.u32[(s + STAT_OFFSET_TOTAL_BYTES_FREE) >> 2]!,
            num_allocations_active: v.u32[(s + STAT_OFFSET_NUM_ALLOCATIONS_ACTIVE) >> 2]!,
            num_free_blocks_active: v.u32[(s + STAT_OFFSET_NUM_FREE_BLOCKS_ACTIVE) >> 2]!,
            peak_payload_bytes_in_use: v.u32[(s + STAT_OFFSET_PEAK_PAYLOAD_BYTES_IN_USE) >> 2]!,
            peak_num_allocations: v.u32[(s + STAT_OFFSET_PEAK_NUM_ALLOCATIONS) >> 2]!,
            total_allocate_calls: v.u32[(s + STAT_OFFSET_TOTAL_ALLOCATE_CALLS) >> 2]!,
            total_free_calls: v.u32[(s + STAT_OFFSET_TOTAL_FREE_CALLS) >> 2]!,
            total_reallocate_calls: v.u32[(s + STAT_OFFSET_TOTAL_REALLOCATE_CALLS) >> 2]!,
            failed_allocate_calls: v.u32[(s + STAT_OFFSET_FAILED_ALLOCATE_CALLS) >> 2]!,
            successful_allocate_calls: v.u32[(s + STAT_OFFSET_SUCCESSFUL_ALLOCATE_CALLS) >> 2]!,
            successful_free_calls: v.u32[(s + STAT_OFFSET_SUCCESSFUL_FREE_CALLS) >> 2]!,
         };
      } finally {
         /// #if RUNTIME_GUERRERO_ALLOCATOR_ATOMIC
         this.z_$release_lock();
         /// #endif
      }
   }

   /**
    * **this method is only available if tlsf stats are enabled during compilation**
    * 
    * iterates through all physical blocks in the memory pool and calls the provided walker function for each one
    *
    * this is a powerful debugging tool to inspect the state of the memory pool
    *
    * @param walker - a callback function that receives information about each block
    * @param user_data - an optional value to pass to each invocation of the walker function
    */
   walk_pool(
      walker: TlsfWalker,
      user_data?: unknown
   ): void {
      /// #if RUNTIME_GUERRERO_ALLOCATOR_ATOMIC
      this.z_$acquire_lock();
      /// #endif

      try {
         let start_offset = this.region_start_offset_in_buffer;

         /// #if RUNTIME_GUERRERO_ALLOCATOR_ATOMIC
         start_offset += ALLOCATOR_LOCK_SIZE;
         /// #endif

         /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
         const aligned_stats_size = align_up(STATS_STRUCT_SIZE, ALIGN_SIZE);
         start_offset += aligned_stats_size;
         /// #endif

         const aligned_control_size = align_up(CONTROL_BLOCK_SIZE, ALIGN_SIZE);
         start_offset += aligned_control_size;
         start_offset = align_up(start_offset, ALIGN_SIZE);
         let current_block_hdr = start_offset;

         while (
            current_block_hdr < this.region_end_offset_in_buffer
            && !block_is_last(this.views, current_block_hdr)
         ) {
            const user_ptr = block_user_ptr_from_header(current_block_hdr);
            const payload_size = block_get_payload_size(this.views, current_block_hdr);
            const is_used = !block_is_free(this.views, current_block_hdr);

            walker(
               {
                  ptr: user_ptr,
                  size: payload_size,
                  used: is_used,
                  block_header_offset: current_block_hdr,
               },
               user_data
            );

            current_block_hdr = block_next_header_offset(this.views, current_block_hdr);
         }
      } finally {
         /// #if RUNTIME_GUERRERO_ALLOCATOR_ATOMIC
         this.z_$release_lock();
         /// #endif
      }
   }
   /// #endif

   allocate(
      size: number,
      owner?: IViewConstructor<any>,
      parent_ptr?: Pointer
   ): Pointer {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      /// #if RUNTIME_GUERRERO_ALLOCATOR_ATOMIC
      this.z_$acquire_lock();
      /// #endif

      try {
         /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
         this.views.u32[(this.z_$stats_offset + STAT_OFFSET_TOTAL_ALLOCATE_CALLS) >> 2]!++;
         /// #endif

         const adjusted_size = adjust_request_size(size, ALIGN_SIZE);

         logger.trace(`ALLOCATE request: ${size} bytes (adjusted to ${adjusted_size})`);

         if (adjusted_size === 0) {
            logger.warn(`ALLOCATE: request for size ${size} resulted in adjusted size 0. returning null ptr`);

            /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
            this.views.u32[(this.z_$stats_offset + STAT_OFFSET_FAILED_ALLOCATE_CALLS) >> 2]!++;
            /// #endif

            return NULLPTR;
         }

         let block_hdr_offset: number;

         /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
         block_hdr_offset = block_locate_free(this.views, this.z_$control_offset, this.z_$stats_offset, adjusted_size);
         /// #else
         block_hdr_offset = block_locate_free(this.views, this.z_$control_offset, undefined, adjusted_size);
         /// #endif

         if (block_hdr_offset !== NULL_BLOCK_SENTINEL_OFFSET) {
            logger.trace(`ALLOCATE: found suitable free block at header offset ${block_hdr_offset}`);

            let user_ptr: number;

            /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
            user_ptr = block_prepare_used(this.views, this.z_$control_offset, this.z_$stats_offset, this.region_end_offset_in_buffer, block_hdr_offset, adjusted_size);
            /// #else
            user_ptr = block_prepare_used(this.views, this.z_$control_offset, undefined, this.region_end_offset_in_buffer, block_hdr_offset, adjusted_size);
            /// #endif

            if (
               user_ptr !== 0
               && user_ptr !== NULLPTR
            ) {
               this.views.u8.fill(0, user_ptr, user_ptr + adjusted_size);

               logger.trace(`ALLOCATE: success -> ptr=${user_ptr}`);

               /// #if IS_SAFETY_ENABLED
               if (
                  owner
                  && this.allocation_registry
               ) {
                  this.allocation_registry.register(user_ptr, owner, parent_ptr);
               }
               /// #endif

               /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
               this.views.u32[(this.z_$stats_offset + STAT_OFFSET_SUCCESSFUL_ALLOCATE_CALLS) >> 2]!++;

               const current_num_active = ++this.views.u32[(this.z_$stats_offset + STAT_OFFSET_NUM_ALLOCATIONS_ACTIVE) >> 2]!;
               const current_payload_in_use = this.views.u32[(this.z_$stats_offset + STAT_OFFSET_PAYLOAD_BYTES_IN_USE) >> 2]! += adjusted_size;
               const current_overhead_in_use = this.views.u32[(this.z_$stats_offset + STAT_OFFSET_OVERHEAD_BYTES_IN_USE) >> 2]! -= MINIMAL_BLOCK_HEADER_SIZE; // FIXME: should this be a plus?

               this.views.u32[(this.z_$stats_offset + STAT_OFFSET_TOTAL_BYTES_IN_USE) >> 2] = current_payload_in_use + current_overhead_in_use;

               if (current_payload_in_use > this.views.u32[(this.z_$stats_offset + STAT_OFFSET_PEAK_PAYLOAD_BYTES_IN_USE) >> 2]!) {
                  this.views.u32[(this.z_$stats_offset + STAT_OFFSET_PEAK_PAYLOAD_BYTES_IN_USE) >> 2] = current_payload_in_use;
               }

               if (current_num_active > this.views.u32[(this.z_$stats_offset + STAT_OFFSET_PEAK_NUM_ALLOCATIONS) >> 2]!) {
                  this.views.u32[(this.z_$stats_offset + STAT_OFFSET_PEAK_NUM_ALLOCATIONS) >> 2] = current_num_active;
               }
               /// #endif

               return user_ptr;
            }
         }

         /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
         this.views.u32[(this.z_$stats_offset + STAT_OFFSET_FAILED_ALLOCATE_CALLS) >> 2]!++;
         /// #endif

         /// #if IS_SAFETY_ENABLED
         {
            const message = `failed to allocate ${size} (adjusted ${adjusted_size}) bytes. OUT OF MEMORY!`;

            logger.critical(message);
            throw new Error(message);
         }
         /// #endif
      } finally {
         /// #if RUNTIME_GUERRERO_ALLOCATOR_ATOMIC
         this.z_$release_lock();
         /// #endif
      }
   }

   free(
      user_ptr: Pointer
   ): boolean {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      /// #if RUNTIME_GUERRERO_ALLOCATOR_ATOMIC
      this.z_$acquire_lock();
      /// #endif

      try {
         /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
         this.views.u32[(this.z_$stats_offset + STAT_OFFSET_TOTAL_FREE_CALLS) >> 2]!++;
         /// #endif

         logger.trace(`FREE request: ptr=${user_ptr}`);

         if (user_ptr === NULLPTR) {
            logger.trace(`FREE: skipped (null ptr)`);

            return false;
         }

         const block_hdr_offset = block_header_from_user_ptr(user_ptr);

         /// #if IS_SAFETY_ENABLED
         if (
            block_hdr_offset < this.region_start_offset_in_buffer
            || block_hdr_offset >= this.region_end_offset_in_buffer
         ) {
            {
               const message = `attempted to free pointer (user=${user_ptr}, header=${block_hdr_offset}) outside of managed pool bounds [${this.region_start_offset_in_buffer}-${this.region_end_offset_in_buffer})`;

               logger.critical(message);
               throw new Error(message);
            }
         }
         /// #endif

         /// #if IS_SAFETY_ENABLED
         if (block_is_free(this.views, block_hdr_offset)) {
            {
               const message = `double free detected for user pointer=${user_ptr} (block header=${block_hdr_offset})`;

               logger.critical(message);
               throw new Error(message);
            }
         }
         /// #endif

         const payload_size = block_get_payload_size(this.views, block_hdr_offset);

         /// #if IS_SAFETY_ENABLED
         try {
            this.views.u8.fill(0xCC, user_ptr, user_ptr + payload_size);

            logger.trace(`FREE: stomped ${payload_size} bytes at ptr ${user_ptr}`);
         } catch (e) {
            {
               const message = `failed to stomp memory at ptr ${user_ptr} with size ${payload_size}`;

               logger.critical(message);
               throw new Error(message, { cause: e });
            }
         }

         if (this.allocation_registry) {
            this.allocation_registry.unregister(user_ptr);
         }
         /// #endif

         /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
         this.views.u32[(this.z_$stats_offset + STAT_OFFSET_SUCCESSFUL_FREE_CALLS) >> 2]!++;
         this.views.u32[(this.z_$stats_offset + STAT_OFFSET_NUM_ALLOCATIONS_ACTIVE) >> 2]!--;

         const current_payload_in_use = this.views.u32[(this.z_$stats_offset + STAT_OFFSET_PAYLOAD_BYTES_IN_USE) >> 2]! -= payload_size;
         const current_overhead_in_use = this.views.u32[(this.z_$stats_offset + STAT_OFFSET_OVERHEAD_BYTES_IN_USE) >> 2]! -= MINIMAL_BLOCK_HEADER_SIZE;

         this.views.u32[(this.z_$stats_offset + STAT_OFFSET_TOTAL_BYTES_IN_USE) >> 2] = current_payload_in_use + current_overhead_in_use;
         /// #endif

         block_mark_as_free(this.views, block_hdr_offset);

         logger.trace(`FREE: block marked free. merging...`);

         let current_block_hdr_offset: number;

         /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
         current_block_hdr_offset = block_merge_prev(this.views, this.z_$control_offset, this.z_$stats_offset, block_hdr_offset);
         current_block_hdr_offset = block_merge_next(this.views, this.z_$control_offset, this.z_$stats_offset, this.region_end_offset_in_buffer, current_block_hdr_offset);

         block_insert(this.views, this.z_$control_offset, this.z_$stats_offset, current_block_hdr_offset);
         /// #else
         current_block_hdr_offset = block_merge_prev(this.views, this.z_$control_offset, undefined, block_hdr_offset);
         current_block_hdr_offset = block_merge_next(this.views, this.z_$control_offset, undefined, this.region_end_offset_in_buffer, current_block_hdr_offset);

         block_insert(this.views, this.z_$control_offset, undefined, current_block_hdr_offset);
         /// #endif

         logger.trace(`FREE: success. block merged and reinserted`);

         return true;
      } finally {
         /// #if RUNTIME_GUERRERO_ALLOCATOR_ATOMIC
         this.z_$release_lock();
         /// #endif
      }
   }

   reallocate(
      old_user_ptr: Pointer,
      new_payload_size: number,
      owner?: IViewConstructor<any>,
      parent_ptr?: Pointer,
   ): Pointer {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      /// #if RUNTIME_GUERRERO_ALLOCATOR_ATOMIC
      this.z_$acquire_lock();
      /// #endif

      try {
         /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
         this.views.u32[(this.z_$stats_offset + STAT_OFFSET_TOTAL_REALLOCATE_CALLS) >> 2]!++;
         /// #endif

         logger.trace(`REALLOCATE request: old_ptr=${old_user_ptr}, new_size=${new_payload_size}`);

         if (new_payload_size === 0) {
            if (old_user_ptr !== NULLPTR) {
               logger.trace(`REALLOCATE: size is 0, freeing old pointer.`);
               /// #if RUNTIME_GUERRERO_ALLOCATOR_ATOMIC
               this.z_$release_lock();
               /// #endif
               try {
                  this.free(old_user_ptr);
               } finally {
                  /// #if RUNTIME_GUERRERO_ALLOCATOR_ATOMIC
                  this.z_$acquire_lock();
                  /// #endif
               }
            }

            return NULLPTR;
         }

         if (old_user_ptr === NULLPTR) {
            logger.trace(`REALLOCATE: old pointer is null, delegating to allocate.`);
            /// #if RUNTIME_GUERRERO_ALLOCATOR_ATOMIC
            this.z_$release_lock();
            /// #endif

            try {
               return this.allocate(new_payload_size, owner, parent_ptr);
            } finally {
               /// #if RUNTIME_GUERRERO_ALLOCATOR_ATOMIC
               this.z_$acquire_lock();
               /// #endif
            }
         }

         const old_block_hdr_offset = block_header_from_user_ptr(old_user_ptr);

         /// #if IS_SAFETY_ENABLED
         if (
            old_block_hdr_offset < this.region_start_offset_in_buffer
            || old_block_hdr_offset >= this.region_end_offset_in_buffer
         ) {
            {
               const message = `old_user_ptr (user ${old_user_ptr} -> hdr ${old_block_hdr_offset}) is out of pool region [${this.region_start_offset_in_buffer}-${this.region_end_offset_in_buffer})`;

               logger.critical(message);
               throw new Error(message);
            }
         }

         if (block_is_free(this.views, old_block_hdr_offset)) {
            {
               const message = `old_user_ptr (user ${old_user_ptr}) points to a block that is already free`;

               logger.critical(message);
               throw new Error(message);
            }
         }
         /// #endif

         const old_block_payload_size = block_get_payload_size(this.views, old_block_hdr_offset);
         const adjusted_new_size = adjust_request_size(new_payload_size, ALIGN_SIZE);

         if (
            adjusted_new_size === 0
            && new_payload_size > 0
         ) {
            logger.warn(`REALLOCATE: adjusted size for ${new_payload_size} is 0. returning null.`);
            return NULLPTR;
         }

         if (adjusted_new_size === old_block_payload_size) {
            logger.trace(`REALLOCATE: size unchanged (${old_block_payload_size}), returning old ptr.`);
            return old_user_ptr;
         }

         if (
            adjusted_new_size > 0
            && (adjusted_new_size < old_block_payload_size)
            && block_can_split(this.views, old_block_hdr_offset, adjusted_new_size)
         ) {
            /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
            const payload_diff = old_block_payload_size - adjusted_new_size;

            const current_payload_in_use = this.views.u32[(this.z_$stats_offset + STAT_OFFSET_PAYLOAD_BYTES_IN_USE) >> 2]! -= payload_diff;

            const current_overhead = this.views.u32[(this.z_$stats_offset + STAT_OFFSET_OVERHEAD_BYTES_IN_USE) >> 2]!;
            this.views.u32[(this.z_$stats_offset + STAT_OFFSET_TOTAL_BYTES_IN_USE) >> 2] = current_payload_in_use + current_overhead;
            /// #endif

            /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
            block_trim_used(this.views, this.z_$control_offset, this.z_$stats_offset, this.region_end_offset_in_buffer, old_block_hdr_offset, adjusted_new_size);
            /// #else
            block_trim_used(this.views, this.z_$control_offset, undefined, this.region_end_offset_in_buffer, old_block_hdr_offset, adjusted_new_size);
            /// #endif

            logger.trace(`REALLOCATE: shrunk in place. ptr=${old_user_ptr} new_size=${adjusted_new_size}`);

            return old_user_ptr;
         }

         if (adjusted_new_size > old_block_payload_size) {
            const next_block_hdr_offset = block_next_header_offset(this.views, old_block_hdr_offset);

            if (
               next_block_hdr_offset < this.region_end_offset_in_buffer
               && !block_is_last(this.views, next_block_hdr_offset)
               && block_is_free(this.views, next_block_hdr_offset)
            ) {
               const next_block_payload_size = block_get_payload_size(this.views, next_block_hdr_offset);
               const combined_potential_payload = old_block_payload_size + MINIMAL_BLOCK_HEADER_SIZE + next_block_payload_size;

               if (combined_potential_payload >= adjusted_new_size) {
                  /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
                  block_remove(this.views, this.z_$control_offset, this.z_$stats_offset, next_block_hdr_offset);
                  /// #else
                  block_remove(this.views, this.z_$control_offset, undefined, next_block_hdr_offset);
                  /// #endif

                  block_absorb(this.views, old_block_hdr_offset, next_block_hdr_offset);

                  /// #if RUNTIME_GUERRERO_DEBUG_TLSF_STATS_ENABLED
                  const gain = MINIMAL_BLOCK_HEADER_SIZE + next_block_payload_size;
                  let current_payload_in_use = this.views.u32[(this.z_$stats_offset + STAT_OFFSET_PAYLOAD_BYTES_IN_USE) >> 2]! += gain;

                  const current_overhead_in_use = this.views.u32[(this.z_$stats_offset + STAT_OFFSET_OVERHEAD_BYTES_IN_USE) >> 2]!;
                  this.views.u32[(this.z_$stats_offset + STAT_OFFSET_TOTAL_BYTES_IN_USE) >> 2] = current_payload_in_use + current_overhead_in_use;

                  block_trim_used(this.views, this.z_$control_offset, this.z_$stats_offset, this.region_end_offset_in_buffer, old_block_hdr_offset, adjusted_new_size);
                  const actual_final_payload = block_get_payload_size(this.views, old_block_hdr_offset);
                  const growth = actual_final_payload - old_block_payload_size;

                  const previous_payload_val = this.views.u32[(this.z_$stats_offset + STAT_OFFSET_PAYLOAD_BYTES_IN_USE) >> 2]! -= gain;
                  this.views.u32[(this.z_$stats_offset + STAT_OFFSET_PAYLOAD_BYTES_IN_USE) >> 2] = previous_payload_val + growth;
                  this.views.u32[(this.z_$stats_offset + STAT_OFFSET_TOTAL_BYTES_IN_USE) >> 2] = previous_payload_val + growth + current_overhead_in_use;

                  const peak = this.views.u32[(this.z_$stats_offset + STAT_OFFSET_PEAK_PAYLOAD_BYTES_IN_USE) >> 2]!;

                  if ((previous_payload_val + growth) > peak) {
                     this.views.u32[(this.z_$stats_offset + STAT_OFFSET_PEAK_PAYLOAD_BYTES_IN_USE) >> 2] = previous_payload_val + growth;
                  }
                  /// #else
                  block_trim_used(this.views, this.z_$control_offset, undefined, this.region_end_offset_in_buffer, old_block_hdr_offset, adjusted_new_size);
                  /// #endif

                  logger.trace(`REALLOCATE: grew in-place by merging. ptr=${old_user_ptr} new_size=${adjusted_new_size}`);

                  return old_user_ptr;
               }
            }
         }

         {
            let final_owner = owner;
            let inherited_parent_ptr = parent_ptr;

            /// #if IS_SAFETY_ENABLED
            const old_node = this.allocation_registry?.get_node(old_user_ptr);

            inherited_parent_ptr = old_node?.parent_ptr;
            final_owner = owner ?? old_node?.owner;
            /// #endif

            /// #if RUNTIME_GUERRERO_ALLOCATOR_ATOMIC
            this.z_$release_lock();
            /// #endif

            let new_user_ptr;
            try {
               new_user_ptr = this.allocate(new_payload_size, final_owner, inherited_parent_ptr);
            } finally {
               /// #if RUNTIME_GUERRERO_ALLOCATOR_ATOMIC
               this.z_$acquire_lock();
               /// #endif
            }

            if (new_user_ptr === NULLPTR) {
               logger.warn(`REALLOCATE: failed to move to new location. returning NULLPTR`);

               return NULLPTR;
            }

            /// #if IS_SAFETY_ENABLED
            if (
               this.allocation_registry
               && old_node
            ) {
               const new_node = this.allocation_registry.get_node(new_user_ptr);

               if (new_node) {
                  for (const child_ptr of old_node.children) {
                     const child_node = this.allocation_registry.get_node(child_ptr);

                     if (child_node) {
                        child_node.parent_ptr = new_user_ptr;
                     }

                     new_node.children.add(child_ptr);
                  }

                  old_node.children.clear();
               }
            }
            /// #endif

            const bytes_to_copy = Math.min(old_block_payload_size, adjusted_new_size);

            if (bytes_to_copy > 0) {
               this.views.u8.copyWithin(new_user_ptr, old_user_ptr, old_user_ptr + bytes_to_copy);
            }

            /// #if RUNTIME_GUERRERO_ALLOCATOR_ATOMIC
            this.z_$release_lock();
            /// #endif

            try {
               this.free(old_user_ptr);
            } finally {
               /// #if RUNTIME_GUERRERO_ALLOCATOR_ATOMIC
               this.z_$acquire_lock();
               /// #endif
            }

            logger.trace(`REALLOCATE: moved to new location. old=${old_user_ptr} new=${new_user_ptr} copy_bytes=${bytes_to_copy}`);

            return new_user_ptr;
         }
      } finally {
         /// #if RUNTIME_GUERRERO_ALLOCATOR_ATOMIC
         this.z_$release_lock();
         /// #endif
      }
   }

   z_$acquire_lock(): void {
      while (Atomics.compareExchange(this.z_$lock_view!, 0, 0, 1) !== 0) {
         // busy spin
      }
   }

   z_$release_lock(): void {
      Atomics.store(this.z_$lock_view!, 0, 0);
   }
}