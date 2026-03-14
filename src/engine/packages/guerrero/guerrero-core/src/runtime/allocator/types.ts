'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/runtime/allocator/types.ts
 */

import type { Pointer } from '@eldritch-engine/type-utils/guerrero/index';

/** opaque type representing a memory pool managed by tlsf */
export type TlsfPool = ArrayBufferLike;

/** */
export interface TlsfBlockHeader {
   /** offset of the previous physical block's header */
   prev_phys_block_offset: Pointer;
   /** size of the current block's payload + status bits */
   size_with_flags: number;
   /** offset of the next free block in the list */
   next_free_offset: Pointer;
   /** offset of the previous free block in the list */
   prev_free_offset: Pointer;
}

/** represents a block's basic information for debugging or walking the pool */
export interface TlsfBlockInfo {
   /** user pointer (start of usable data area) */
   ptr: Pointer;
   /** payload size */
   size: number;
   /** true if used, false if free */
   used: boolean;
   /** actual start of the block_header_t structure in memory */
   block_header_offset: Pointer;
}

/** walker function type for tlsf_walk_pool */
export type TlsfWalker = (info: TlsfBlockInfo, user_data?: unknown) => void;

/**
 * represents a handle to an allocation made by TlsfAllocator
 * 
 * extends the generic AllocationHandle with tlsf-specific details if needed, though for basic IAllocator, only offset and size are strictly required externally
 * 
 * the `block_offset` here is the actual start of the tlsf block header
 */
export interface TlsfAllocationHandle {
   /** byte offset of the allocation */
   readonly offset: Pointer;
   /** size of the allocation in bytes */
   readonly size: number;

   /** points to the start of the block_header_t structure */
   block_offset: Pointer;
   /** points to the start of the user data area */
   user_ptr_offset: Pointer;
}

export interface TlsfStatistics {
   /** total size of the managed memory region */
   pool_total_bytes: number;
   /** bytes used by tlsf for its initial structures (first block header + sentinel header) */
   pool_overhead_bytes: number;

   /** sum of payload sizes of all USED blocks */
   payload_bytes_in_use: number;
   /** sum of header sizes (MINIMAL_BLOCK_HEADER_SIZE) for all USED blocks */
   overhead_bytes_in_use: number;
   /** payload_bytes_in_use + overhead_bytes_in_use */
   total_bytes_in_use: number;

   /** sum of payload sizes of all FREE blocks */
   payload_bytes_free: number;
   /** sum of header sizes (BLOCK_HEADER_FULL_SIZE) for all FREE blocks */
   overhead_bytes_free: number;
   /** payload_bytes_free + overhead_bytes_free */
   total_bytes_free: number;

   /** count of current USED blocks */
   num_allocations_active: number;
   /** count of current FREE blocks */
   num_free_blocks_active: number;

   /** maximum payload_bytes_in_use observed */
   peak_payload_bytes_in_use: number;
   /** maximum num_allocations_active observed */
   peak_num_allocations: number;

   /** counter for successful and failed allocate() */
   total_allocate_calls: number;
   /** counter for successful and nop free() */
   total_free_calls: number;
   /** counter for reallocate() */
   total_reallocate_calls: number;
   /** counter for allocations that returned NULLPTR */
   failed_allocate_calls: number;
   /** counter for successful allocations */
   successful_allocate_calls: number;
   /** counter for frees that actually freed a block */
   successful_free_calls: number;
}