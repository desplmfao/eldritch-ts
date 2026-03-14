'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/backends/ecs-storage-backend-archetype/src/operations/query/types.ts
 */

/**
 * controls how many entities are processed in an async loop before yielding to the event loop
 * 
 * architectural note:
 *
 * keeping this value high is critical for throughput
 * 
 * yielding involves promise resolution microtask scheduling, which has significant overhead compared to a raw loop
 */
export const ASYNC_YIELD_BATCH_SIZE = 16384;

/**
 * controls the size of the buffer used for query iterators (.view())
 * 
 * architectural note:
 *
 * query functions maintain complex internal state (especially reactive queries with bitset cursors)
 *
 * saving/restoring this state to the 'cursor' object on every batch boundary is expensive
 *
 * increasing this reduces the number of jit context switches, but increases memory
 */
export const QUERY_BATCH_SIZE = 128;

/** */
export const SYNC_SCRATCH_IDS = new Uint32Array(0);

/** */
export const SYNC_SCRATCH_COMPS = new Array(32);

export const enum QueryTarget {
   Entity,
   Component
}

export const enum QueryMode {
   Direct, // .each()
   Batch   // .view()
}

/**
 * tracks the progress of a query execution across multiple batches (for view/iterator)
 */
export interface QueryCursor {
   /** standard: index in context.archetypes */
   archetype_index: number;
   /** standard: index of the current page within the archetype */
   page_index: number;
   /** standard/reactive: index of the entity within the current page/leaf */
   entity_index: number;
   /** reactive: index in the summary bitset array */
   summary_index: number;

   /** reactive: current leaf bitmask being processed */
   current_leaf: number;
   /** reactive: base entity id for the current leaf */
   current_leaf_base_index: number;

   /** reactive: current summary bitmask being processed */
   current_summary: number;
   /** reactive: base index for the current summary */
   current_base_index: number;

   /** reactive: persists the last archetype id to avoid re-lookups across batches */
   last_internal_id: number;
}

export type JITQueryFunction = (
   /** 
    * a persistent array of arguments required for the query execution
    * 
    * structure depends on query type:
    * - standard: [archetypes[], removed_leafs_u32, entity_records_u32, arch_by_id[], generations_u16, zombie_leafs_u32]
    * - reactive: [bitset_summaries[], bitset_leafs[], entity_records_u32, arch_by_id[], allowed_mask_u8, removed_leafs_u32, generations_u16, zombie_leafs_u32]
    */
   args: any[],

   /** used for batch mode state restoration */
   cursor: QueryCursor | undefined,

   /** used for batch mode output */
   out_ids: Uint32Array | undefined,
   /** used for batch mode output */
   out_components: any[] | undefined,
   /** used for batch mode output */
   batch_limit: number,

   /** used for direct mode */
   callback: Function,
   /** used for direct mode */
   yield_every: number
) => number | Promise<void>;

/**
 * global pool for temporary buffers to avoid gc churn in hot paths
 */
export class BufferPool {
   static u32_pool: Uint32Array[] = [];
   static u8_pool: Uint8Array[] = [];
   static any_pool: any[][] = [];

   static rent_u32(): Uint32Array {
      if (this.u32_pool.length > 0) {
         return this.u32_pool.pop()!;
      }

      return new Uint32Array(QUERY_BATCH_SIZE);
   }

   static return_u32(buffer: Uint32Array): void {
      if (buffer.length !== QUERY_BATCH_SIZE) {
         return;
      }

      this.u32_pool.push(buffer);
   }

   static rent_u8(size: number): Uint8Array {
      if (this.u8_pool.length > 0) {
         const buf = this.u8_pool.pop()!;
         if (buf.length >= size) {
            return buf;
         }
      }

      return new Uint8Array(size);
   }

   static return_u8(buffer: Uint8Array): void {
      if (this.u8_pool.length > 256) {
         return;
      }

      this.u8_pool.push(buffer);
   }

   static rent_any(size: number): any[] {
      if (this.any_pool.length > 0) {
         const arr = this.any_pool.pop()!;

         if (arr.length >= size) {
            return arr;
         }
      }

      return new Array(size);
   }

   static return_any(buffer: any[]): void {
      buffer.fill(null);

      if (buffer.length > (QUERY_BATCH_SIZE * 8)) {
         return;
      }

      this.any_pool.push(buffer);
   }
}

export class DisposableQueryContext {
   execution_args: any[];
   is_reactive: boolean;
   cache_key: string;
   is_empty: boolean;

   z_$is_transient: boolean = false;
   z_$mask_to_return?: Uint8Array;

   constructor(
      execution_args: any[],
      is_reactive: boolean,
      cache_key: string,
      is_empty: boolean = false
   ) {
      this.execution_args = execution_args;
      this.is_reactive = is_reactive;
      this.cache_key = cache_key;
      this.is_empty = is_empty;
   }

   [Symbol.dispose]() {
      if (
         this.z_$is_transient
         && this.z_$mask_to_return
      ) {
         BufferPool.return_u8(this.z_$mask_to_return);
      }
   }
}