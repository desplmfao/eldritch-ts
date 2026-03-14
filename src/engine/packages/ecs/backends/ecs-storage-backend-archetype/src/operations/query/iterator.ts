'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/backends/ecs-storage-backend-archetype/src/operations/query/iterator.ts
 */

import type { ComponentConstructor } from '@eldritch-engine/ecs-core/types/component';
import type { EntityId } from '@eldritch-engine/ecs-core/types/entity';

import {
   type JITQueryFunction,
   type QueryCursor,
   QUERY_BATCH_SIZE,
   BufferPool
} from '@self/operations/query/types';

export class BatchIterator<CC extends ComponentConstructor[]> implements IterableIterator<[EntityId, { [K in keyof CC]: InstanceType<CC[K]>; }]> {
   z_$fn: JITQueryFunction;
   z_$args: any[];

   z_$cursor: QueryCursor = {
      archetype_index: 0,
      page_index: 0,
      entity_index: 0,
      summary_index: 0,
      current_leaf: 0,
      current_leaf_base_index: 0,
      current_summary: 0,
      current_base_index: 0,
      last_internal_id: -1
   };

   z_$ids: Uint32Array;
   z_$comps?: { [K in keyof CC]: InstanceType<CC[K]>; };
   z_$tuple_ref: { [K in keyof CC]: InstanceType<CC[K]>; };

   z_$batch_count: number = 0;
   z_$current_idx: number = 0;
   z_$done: boolean = false;
   z_$col_count: number;

   z_$result: IteratorResult<[EntityId, { [K in keyof CC]: InstanceType<CC[K]>; }]>;

   constructor(
      fn: JITQueryFunction,
      args: any[],
      col_count: number,
      has_components: boolean
   ) {
      this.z_$fn = fn;
      this.z_$args = args;
      this.z_$col_count = col_count;

      this.z_$ids = BufferPool.rent_u32();

      this.z_$comps = (
         has_components
         && col_count > 0
      )
         ? (BufferPool.rent_any(QUERY_BATCH_SIZE * col_count) as { [K in keyof CC]: InstanceType<CC[K]>; })
         : undefined;

      this.z_$tuple_ref = new Array(col_count).fill(null) as { [K in keyof CC]: InstanceType<CC[K]>; };

      this.z_$result = {
         done: false,
         value: [0, this.z_$tuple_ref]
      };

      this.z_$refill();
   }

   z_$refill(): void {
      this.z_$current_idx = 0;

      const result = this.z_$fn(
         this.z_$args,
         this.z_$cursor,
         this.z_$ids,
         this.z_$comps,
         QUERY_BATCH_SIZE,
         undefined!,
         0
      );

      this.z_$batch_count = result as number;

      if (this.z_$batch_count === 0) {
         this.z_$done = true;
      }
   }

   next(): IteratorResult<[EntityId, { [K in keyof CC]: InstanceType<CC[K]>; }]> {
      if (this.z_$done) {
         this.z_$result.done = true;
         this.z_$result.value = undefined;

         return this.z_$result;
      }

      if (this.z_$current_idx >= this.z_$batch_count) {
         this.z_$refill();

         if (this.z_$done) {
            this.z_$result.done = true;
            this.z_$result.value = undefined;

            return this.z_$result;
         }
      }

      const id = this.z_$ids[this.z_$current_idx]!;

      if (this.z_$comps) {
         const base = this.z_$current_idx * this.z_$col_count;

         for (let i = 0; i < this.z_$col_count; i++) {
            this.z_$tuple_ref[i] = this.z_$comps[base + i]!;
         }
      }

      this.z_$current_idx++;

      this.z_$result.value[0] = id;

      return this.z_$result;
   }

   return(): IteratorResult<[EntityId, { [K in keyof CC]: InstanceType<CC[K]>; }]> {
      if (this.z_$ids) {
         BufferPool.return_u32(this.z_$ids);

         // @ts-expect-error
         this.z_$ids = null;
      }

      if (this.z_$comps) {
         BufferPool.return_any(this.z_$comps);

         this.z_$comps = undefined;
      }

      this.z_$done = true;
      this.z_$result.done = true;
      this.z_$result.value = undefined;

      return this.z_$result;
   }

   [Symbol.dispose](): void {
      this.return();
   }

   [Symbol.iterator](): IterableIterator<[EntityId, { [K in keyof CC]: InstanceType<CC[K]>; }]> {
      return this;
   }
}

export class EntityBatchIterator implements IterableIterator<EntityId> {
   z_$fn: JITQueryFunction;
   z_$args: any[];

   z_$cursor: QueryCursor = {
      archetype_index: 0,
      page_index: 0,
      entity_index: 0,
      summary_index: 0,
      current_leaf: 0,
      current_leaf_base_index: 0,
      current_summary: 0,
      current_base_index: 0,
      last_internal_id: -1
   };

   z_$ids: Uint32Array;
   z_$batch_count: number = 0;
   z_$current_idx: number = 0;
   z_$done: boolean = false;

   z_$result: IteratorResult<EntityId>;

   constructor(fn: JITQueryFunction, args: any[]) {
      this.z_$fn = fn;
      this.z_$args = args;
      this.z_$ids = BufferPool.rent_u32();

      this.z_$result = {
         done: false,
         value: 0
      };

      this.z_$refill();
   }

   z_$refill(): void {
      this.z_$current_idx = 0;

      const result = this.z_$fn(
         this.z_$args,
         this.z_$cursor,
         this.z_$ids,
         undefined,
         QUERY_BATCH_SIZE,
         undefined!,
         0
      );

      this.z_$batch_count = result as number;

      if (this.z_$batch_count === 0) {
         this.z_$done = true;
      }
   }

   next(): IteratorResult<EntityId> {
      if (this.z_$done) {
         this.z_$result.done = true;
         this.z_$result.value = undefined;

         return this.z_$result;
      }

      if (this.z_$current_idx >= this.z_$batch_count) {
         this.z_$refill();

         if (this.z_$done) {
            this.z_$result.done = true;
            this.z_$result.value = undefined;

            return this.z_$result;
         }
      }

      this.z_$result.value = this.z_$ids[this.z_$current_idx++]!;

      return this.z_$result;
   }

   return(): IteratorResult<EntityId> {
      if (this.z_$ids) {
         BufferPool.return_u32(this.z_$ids);

         // @ts-expect-error
         this.z_$ids = null;
      }

      this.z_$done = true;
      this.z_$result.done = true;
      this.z_$result.value = undefined;

      return this.z_$result;
   }

   [Symbol.dispose](): void {
      this.return();
   }

   [Symbol.iterator](): IterableIterator<EntityId> {
      return this;
   }
}