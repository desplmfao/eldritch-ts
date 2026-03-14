'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/dynamic/dynamic-sparseset.ts
 */

import type { IAllocator, IView, IViewConstructor, Pointer, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';
import type { IMemoryViews } from '@eldritch-engine/type-utils/guerrero/views';
import { Struct } from '@eldritch-engine/type-utils/guerrero/struct';

import { default_logger } from '@eldritch-engine/logger-core/logger';

import { NULLPTR } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';
import { GUERRERO_SCHEMA_PLACEHOLDER } from '@eldritch-engine/guerrero-core/runtime/placeholder';

import type { IGuerreroArray, IGuerreroSparseSet } from '@eldritch-engine/type-utils/guerrero/interfaces';

/** */
export const OFFSET_COUNT = 0;
/** */
export const OFFSET_DENSE_PTR = 4;
/** */
export const OFFSET_SPARSE_PTR = 8;
/** */
export const CONTROL_BLOCK_SIZE = 12;

export abstract class DynamicSparseSet extends Struct implements IGuerreroSparseSet {
   static override readonly z_$schema: SchemaLayout = GUERRERO_SCHEMA_PLACEHOLDER;

   z_$array_view_constructor: IViewConstructor<IGuerreroArray<number>>;
   z_$dense_array_view!: IGuerreroArray<number>;
   z_$sparse_array_view!: IGuerreroArray<number>;

   constructor(
      buffer: ArrayBufferLike,
      byte_offset: Pointer,
      allocator: IAllocator,
      //
      owner_constructor: IViewConstructor<IView> | undefined,
      owner_allocation_ptr: Pointer | undefined,
      //
      is_new_instance: boolean,
      //
      array_view_constructor: IViewConstructor<IGuerreroArray<number>>,
   ) {
      super(
         buffer,
         byte_offset,
         allocator,
         //
         owner_constructor,
         owner_allocation_ptr,
         //
         is_new_instance
      );

      this.z_$array_view_constructor = array_view_constructor;

      this.z_$dense_array_view = new this.z_$array_view_constructor(
         this.z_$allocator!.buffer,
         0,
         this.z_$allocator!,
         //
         this.constructor as IViewConstructor,
         this.z_$byte_offset
      );

      this.z_$sparse_array_view = new this.z_$array_view_constructor(
         this.z_$allocator!.buffer,
         0,
         this.z_$allocator!,
         //
         this.constructor as IViewConstructor,
         this.z_$byte_offset
      );
   }

   get z_$h_views(): IMemoryViews {
      return this.z_$allocator!.views;
   }

   get size(): number {
      const ptr = this.z_$control_block_ptr;

      if (ptr === NULLPTR) {
         return 0;
      }

      return this.z_$h_views.u32[(ptr + OFFSET_COUNT) >> 2]!;
   }

   has(
      num: number
   ): boolean {
      if (this.z_$control_block_ptr === NULLPTR) {
         return false;
      }

      const index = this.z_$sparse.get(num);

      return index != null
         && index < this.size
         && this.z_$dense.get(index) === num;
   }

   add(
      num: number
   ): boolean {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      if (this.has(num)) {
         return false;
      }

      logger.trace(`ADD ${num}`);

      this.z_$initialize();

      if (num >= this.z_$sparse.length) {
         this.z_$sparse.length = num + 1;
      }

      const index = this.size;

      this.z_$dense.push(num);
      this.z_$sparse.set(num, index);
      this.z_$set_size(index + 1);

      return true;
   }

   delete(
      num: number
   ): boolean {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      // (sparse[num] < size) && (dense[sparse[num]] == num)
      if (!this.has(num)) {
         return false;
      }

      logger.trace(`DELETE ${num}`);

      const index_of_entity_to_remove = this.z_$sparse.get(num)!;
      const current_size = this.size;
      const new_size = current_size - 1;

      if (index_of_entity_to_remove < new_size) {
         const last_entity = this.z_$dense.get(new_size)!;

         this.z_$dense.set(index_of_entity_to_remove, last_entity);
         this.z_$sparse.set(last_entity, index_of_entity_to_remove);
      }

      this.z_$set_size(new_size);
      this.z_$dense.length = new_size;

      return true;
   }

   clear(): void {
      if (this.z_$control_block_ptr === NULLPTR) {
         return;
      }

      this.z_$set_size(0);

      this.z_$dense.length = 0;
      this.z_$sparse.length = 0;
   }

   override free(): void {
      const ptr = this.z_$control_block_ptr;

      if (ptr === NULLPTR) {
         return;
      }

      this.z_$dense.free();
      this.z_$sparse.free();
      this.z_$allocator!.free(ptr);
      this.z_$control_block_ptr = NULLPTR;
   }

   each(
      callback: (
         value: number
      ) => void
   ): void {
      if (this.z_$control_block_ptr === NULLPTR) {
         return;
      }

      const count = this.size;
      const dense = this.z_$dense;

      for (let i = 0; i < count; i++) {
         callback(dense.get(i)!);
      }
   }

   *values(): IterableIterator<number> {
      const count = this.size;

      for (let i = 0; i < count; i++) {
         yield this.z_$dense.get(i)!;
      }
   }

   keys(): IterableIterator<number> {
      return this.values();
   }

   *entries(): IterableIterator<[number, number]> {
      for (const value of this.values()) {
         yield [value, value];
      }
   }

   [Symbol.iterator](): IterableIterator<number> {
      return this.values();
   }

   override z_$copy_from(
      source: this | Iterable<number>
   ): void {
      if (source == null) {
         return;
      }

      this.clear();

      for (const entity_id of source) {
         this.add(entity_id);
      }
   }

   z_$hash(): number {
      let hash = 17;

      for (const num of this.values()) {
         hash = (hash ^ (num | 0)) | 0;
      }

      return hash;
   }

   z_$equals(other: this): boolean {
      if (this.size !== other.size) {
         return false;
      }

      for (const num of this.values()) {
         if (!other.has(num)) {
            return false;
         }
      }

      return true;
   }

   get z_$control_block_ptr(): Pointer {
      return this.z_$views.u32[this.z_$byte_offset >> 2]!;
   }

   set z_$control_block_ptr(ptr: Pointer) {
      this.z_$views.u32[this.z_$byte_offset >> 2] = ptr;
   }

   get z_$dense(): IGuerreroArray<number> {
      this.z_$dense_array_view.z_$byte_offset = this.z_$control_block_ptr + OFFSET_DENSE_PTR;

      return this.z_$dense_array_view;
   }

   get z_$sparse(): IGuerreroArray<number> {
      this.z_$sparse_array_view.z_$byte_offset = this.z_$control_block_ptr + OFFSET_SPARSE_PTR;

      return this.z_$sparse_array_view;
   }

   z_$initialize() {
      if (this.z_$control_block_ptr !== NULLPTR) {
         return;
      }

      const control_ptr = this.z_$allocator!.allocate(CONTROL_BLOCK_SIZE, this.constructor as IViewConstructor, this.z_$owner_allocation_ptr);

      if (control_ptr === NULLPTR) {
         throw new Error('out of memory');
      }

      this.z_$control_block_ptr = control_ptr;

      this.z_$h_views.u32[(control_ptr + OFFSET_COUNT) >> 2] = 0;
      this.z_$h_views.u32[(control_ptr + OFFSET_DENSE_PTR) >> 2] = 0;
      this.z_$h_views.u32[(control_ptr + OFFSET_SPARSE_PTR) >> 2] = 0;
   }

   z_$set_size(
      new_size: number
   ) {
      const ptr = this.z_$control_block_ptr;

      if (ptr === NULLPTR) {
         return;
      }

      this.z_$h_views.u32[(ptr + OFFSET_COUNT) >> 2] = new_size;
   }
}