'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/dynamic/set/dynamic-set.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { Pointer, IView, IViewConstructor, SchemaLayout, IAllocator } from '@eldritch-engine/type-utils/guerrero/index';
import type { IMemoryViews } from '@eldritch-engine/type-utils/guerrero/views';
import type { IGuerreroSet } from '@eldritch-engine/type-utils/guerrero/interfaces';
import { Struct } from '@eldritch-engine/type-utils/guerrero/struct';

import { NULLPTR } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';
import { align_offset } from '@eldritch-engine/guerrero-core/layout/calculator';
import { deep_hash } from '@eldritch-engine/utils/hash';

import {
   OFFSET_COUNT,
   OFFSET_CAPACITY,
   OFFSET_DATA_START,
   OFFSET_ENTRY_STRIDE,
   HEADER_SIZE,
   TAG_EMPTY,
   TAG_DELETED,
   INITIAL_CAPACITY,
   LOAD_FACTOR
} from '@self/runtime/skeletons/dynamic/map/dynamic-map';

export abstract class DynamicSet<K, K_Internal extends IView> extends Struct implements IGuerreroSet<K> {
   static override z_$schema: SchemaLayout;

   readonly __key_constructor: IViewConstructor<K_Internal>;
   readonly __key_schema: SchemaLayout;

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
      key_constructor: IViewConstructor<K_Internal>,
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

      this.__key_constructor = key_constructor;
      this.__key_schema = this.__key_constructor.z_$schema;
   }

   get z_$h_views(): IMemoryViews {
      return this.z_$allocator!.views;
   }

   abstract get z_$key_size(): number;
   abstract get z_$key_alignment(): number;
   abstract z_$hash_key(key: K | K_Internal): number;
   abstract z_$write_key_to_slot(views: IMemoryViews, offset: Pointer, value: K | K_Internal): void;
   abstract z_$are_keys_equal(key: K | K_Internal, slot_ptr: Pointer): boolean;
   abstract z_$get_key_from_slot(slot_ptr: Pointer, slot_idx: number): K;
   abstract z_$free_key_in_slot(slot_ptr: Pointer): void;

   get size(): number {
      const ptr = this.z_$control_block_ptr;

      if (ptr === NULLPTR) {
         return 0;
      }

      return this.z_$h_views.u32[(ptr + OFFSET_COUNT) >> 2]!;
   }

   get z_$capacity(): number {
      const ptr = this.z_$control_block_ptr;

      if (ptr === NULLPTR) {
         return 0;
      }

      return this.z_$h_views.u32[(ptr + OFFSET_CAPACITY) >> 2]!;
   }

   get z_$control_block_ptr(): Pointer {
      return this.z_$views.u32[this.z_$byte_offset >> 2]!;
   }

   set z_$control_block_ptr(ptr: Pointer) {
      this.z_$views.u32[this.z_$byte_offset >> 2] = ptr;
   }

   /** @internal */ // TODO: remove this
   z_$read_control_block_field(ptr: Pointer, offset: number): number {
      return this.z_$h_views.u32[(ptr + offset) >> 2]!;
   }

   has(key: K | K_Internal): boolean {
      return this.z_$find_slot(key) !== -1;
   }

   add(key: K | K_Internal): this {
      if (this.z_$control_block_ptr === NULLPTR) {
         this.z_$initialize_table(INITIAL_CAPACITY);
      }

      if ((this.size + 1) > (this.z_$capacity * LOAD_FACTOR)) {
         this.z_$grow();
      }

      const ctrl = this.z_$control_block_ptr;
      const hash = this.z_$hash_key(key);
      const idx = this.z_$find_or_prepare_insert_slot(key, hash, ctrl);

      if (idx === -1) {
         throw new Error('set full or corrupted; could not find insertion slot');
      }

      const metadata_ptr = ctrl + HEADER_SIZE;
      const current_tag = this.z_$h_views.u8[metadata_ptr + idx]!;

      switch (current_tag) {
         case TAG_EMPTY:
         case TAG_DELETED: {
            const slot_ptr = this.z_$get_slot_ptr(idx, ctrl);

            this.z_$h_views.u8[metadata_ptr + idx] = this.z_$get_h2(hash);
            this.z_$write_key_to_slot(this.z_$h_views, slot_ptr, key);
            this.z_$set_size(this.size + 1, ctrl);

            break;
         }

         default: {
            break;
         }
      }

      return this;
   }

   delete(key: K | K_Internal): boolean {
      const ctrl = this.z_$control_block_ptr;

      if (ctrl === NULLPTR) {
         return false;
      }

      const idx = this.z_$find_slot(key);

      if (idx === -1) {
         return false;
      }

      const slot_ptr = this.z_$get_slot_ptr(idx, ctrl);

      this.z_$free_key_in_slot(slot_ptr);

      this.z_$h_views.u8[ctrl + HEADER_SIZE + idx] = TAG_DELETED;
      this.z_$set_size(this.size - 1, ctrl);

      return true;
   }

   clear(): void {
      const ptr = this.z_$control_block_ptr;

      if (ptr === NULLPTR) {
         return;
      }

      const cap = this.z_$capacity;
      const metadata_ptr = ptr + HEADER_SIZE;

      for (let i = 0; i < cap; i++) {
         const tag = this.z_$h_views.u8[metadata_ptr + i]!;

         switch (tag) {
            case TAG_EMPTY:
            case TAG_DELETED: {
               break;
            }

            default: {
               const slot_ptr = this.z_$get_slot_ptr(i, ptr);

               this.z_$free_key_in_slot(slot_ptr);

               break;
            }
         }

         this.z_$h_views.u8[metadata_ptr + i] = TAG_EMPTY;
      }

      this.z_$set_size(0, ptr);
   }

   override free(): void {
      const ptr = this.z_$control_block_ptr;

      if (ptr === NULLPTR) {
         return;
      }

      this.clear();

      this.z_$allocator!.free(ptr);
      this.z_$control_block_ptr = NULLPTR;
   }

   z_$get_h2(hash: number): number {
      return (hash >>> 25) | 1;
   }

   z_$get_slot_ptr(index: number, ctrl_ptr: Pointer): Pointer {
      const data_offset = this.z_$h_views.u32[(ctrl_ptr + OFFSET_DATA_START) >> 2]!;
      const stride = this.z_$h_views.u32[(ctrl_ptr + OFFSET_ENTRY_STRIDE) >> 2]!;

      return ctrl_ptr + data_offset + (index * stride);
   }

   z_$find_slot(key: K | K_Internal): number {
      const ctrl = this.z_$control_block_ptr;

      if (ctrl === NULLPTR) {
         return -1;
      }

      return this.z_$find_slot_internal(key, this.z_$hash_key(key), ctrl);
   }

   z_$find_slot_internal(key: K | K_Internal, hash: number, ctrl: Pointer): number {
      const cap = this.z_$h_views.u32[(ctrl + OFFSET_CAPACITY) >> 2]!;

      const mask = cap - 1;
      const metadata_ptr = ctrl + HEADER_SIZE;

      const h2 = this.z_$get_h2(hash);

      let idx = hash & mask;

      for (let i = 0; i < cap; i++) {
         const tag = this.z_$h_views.u8[metadata_ptr + idx]!;

         switch (tag) {
            case TAG_EMPTY: {
               return -1;
            }

            case h2: {
               const slot_ptr = this.z_$get_slot_ptr(idx, ctrl);

               if (this.z_$are_keys_equal(key, slot_ptr)) {
                  return idx;
               }
            }
         }

         idx = (idx + 1) & mask;
      }

      return -1;
   }

   z_$find_or_prepare_insert_slot(key: K | K_Internal, hash: number, ctrl: Pointer): number {
      const cap = this.z_$h_views.u32[(ctrl + OFFSET_CAPACITY) >> 2]!;

      const mask = cap - 1;
      const metadata_ptr = ctrl + HEADER_SIZE;

      const h2 = this.z_$get_h2(hash);

      let idx = hash & mask;
      let first_deleted = -1;

      for (let i = 0; i < cap; i++) {
         const tag = this.z_$h_views.u8[metadata_ptr + idx];

         switch (tag) {
            case TAG_EMPTY: {
               return (first_deleted === -1)
                  ? idx
                  : first_deleted;
            }

            case TAG_DELETED: {
               if (first_deleted === -1) {
                  first_deleted = idx;
               }

               break;
            }

            case h2: {
               const slot_ptr = this.z_$get_slot_ptr(idx, ctrl);

               if (this.z_$are_keys_equal(key, slot_ptr)) {
                  return idx;
               }

               break;
            }
         }

         idx = (idx + 1) & mask;
      }

      return first_deleted;
   }

   z_$initialize_table(capacity: number): void {
      const ptr = this.z_$allocate_table_block(capacity);

      this.z_$control_block_ptr = ptr;
   }

   z_$allocate_table_block(capacity: number): Pointer {
      const key_align = this.z_$key_alignment;
      const max_align = Math.max(key_align, 8);

      const entry_stride = this.z_$key_size;
      const aligned_stride = align_offset(entry_stride, max_align);

      const data_offset = align_offset(HEADER_SIZE + capacity, max_align);
      const total_size = data_offset + (capacity * aligned_stride);

      const ptr = this.z_$allocator!.allocate(total_size, this.constructor as IViewConstructor, this.z_$owner_allocation_ptr);

      this.z_$h_views.u8.fill(0, ptr, ptr + total_size);

      this.z_$h_views.u32[(ptr + OFFSET_CAPACITY) >> 2] = capacity;
      this.z_$h_views.u32[(ptr + OFFSET_DATA_START) >> 2] = data_offset;
      this.z_$h_views.u32[(ptr + OFFSET_ENTRY_STRIDE) >> 2] = aligned_stride;

      return ptr;
   }

   z_$grow(): void {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      const old_ctrl = this.z_$control_block_ptr;
      const old_cap = this.z_$capacity;

      const new_cap = old_cap * 2;

      logger.trace(`GROW set from ${old_cap} to ${new_cap}`);

      const new_ctrl = this.z_$allocate_table_block(new_cap);

      const old_metadata_ptr = old_ctrl + HEADER_SIZE;
      const new_metadata_ptr = new_ctrl + HEADER_SIZE;

      const old_stride = this.z_$h_views.u32[(old_ctrl + OFFSET_ENTRY_STRIDE) >> 2]!;
      const old_data_start = this.z_$h_views.u32[(old_ctrl + OFFSET_DATA_START) >> 2]!;

      const new_stride = this.z_$h_views.u32[(new_ctrl + OFFSET_ENTRY_STRIDE) >> 2]!;
      const new_data_start = this.z_$h_views.u32[(new_ctrl + OFFSET_DATA_START) >> 2]!;

      let transferred_count = 0;

      for (let i = 0; i < old_cap; i++) {
         const tag = this.z_$h_views.u8[old_metadata_ptr + i]!;

         switch (tag) {
            case TAG_EMPTY:
            case TAG_DELETED: {
               break;
            }

            default: {
               const old_slot_ptr = old_ctrl + old_data_start + (i * old_stride);
               const key = this.z_$get_key_from_slot(old_slot_ptr, i);
               const hash = this.z_$hash_key(key);

               const new_idx = this.z_$find_or_prepare_insert_slot(key, hash, new_ctrl);
               const new_slot_ptr = new_ctrl + new_data_start + (new_idx * new_stride);

               this.z_$h_views.u8.copyWithin(new_slot_ptr, old_slot_ptr, old_slot_ptr + old_stride);
               this.z_$h_views.u8[new_metadata_ptr + new_idx] = tag;

               transferred_count++;

               break;
            }
         }
      }

      this.z_$h_views.u32[(new_ctrl + OFFSET_COUNT) >> 2] = transferred_count;

      this.z_$control_block_ptr = new_ctrl;
      this.z_$allocator!.free(old_ctrl);
   }

   z_$set_size(new_size: number, ctrl_ptr: Pointer): void {
      this.z_$h_views.u32[(ctrl_ptr + OFFSET_COUNT) >> 2] = new_size;
   }

   each(callback: (value: K) => void): void {
      if (this.z_$control_block_ptr === NULLPTR) {
         return;
      }

      const ctrl = this.z_$control_block_ptr;
      const cap = this.z_$capacity;

      const metadata_ptr = ctrl + HEADER_SIZE;

      for (let i = 0; i < cap; i++) {
         const tag = this.z_$h_views.u8[metadata_ptr + i];

         if (tag !== TAG_EMPTY && tag !== TAG_DELETED) {
            const slot_ptr = this.z_$get_slot_ptr(i, ctrl);

            callback(this.z_$get_key_from_slot(slot_ptr, i));
         }
      }
   }

   *values(): IterableIterator<K> {
      if (this.z_$control_block_ptr === NULLPTR) {
         return;
      }

      const ctrl = this.z_$control_block_ptr;
      const cap = this.z_$capacity;

      const metadata_ptr = ctrl + HEADER_SIZE;

      for (let i = 0; i < cap; i++) {
         const tag = this.z_$h_views.u8[metadata_ptr + i];

         switch (tag) {
            case TAG_EMPTY:
            case TAG_DELETED: {
               break;
            }

            default: {
               const slot_ptr = this.z_$get_slot_ptr(i, ctrl);

               yield this.z_$get_key_from_slot(slot_ptr, i);

               break;
            }
         }
      }
   }

   keys(): IterableIterator<K> {
      return this.values();
   }

   *entries(): IterableIterator<[K, K]> {
      for (const value of this.values()) {
         yield [value, value];
      }
   }

   [Symbol.iterator](): IterableIterator<K> {
      return this.values();
   }

   override z_$copy_from(source: this | Set<K> | K[] | Iterable<K>): void {
      if (source === this) {
         return;
      }

      this.clear();

      if (source == null) {
         return;
      }

      // @ts-expect-error
      if (typeof source?.each === 'function') {
         // @ts-expect-error
         source.each((v: K) => {
            this.add(v);
         });
      } else if (Symbol.iterator in source) {
         for (const val of source) {
            this.add(val);
         }
      }
   }

   z_$hash(): number {
      let hash = 17;

      this.each((k) => {
         const kh = (
            k
            // @ts-expect-error
            && typeof k.z_$hash === 'function'
         )
            // @ts-expect-error
            ? k.z_$hash()
            : deep_hash(k);

         hash = (hash ^ kh) | 0;
      });

      return hash;
   }

   z_$equals(other: this | Set<K>): boolean {
      if (this === other) {
         return true;
      };

      if (this.size !== other.size) {
         return false;
      }

      let all_match = true;

      this.each((value) => {
         if (!all_match) {
            return;
         }

         if (!other.has(value)) {
            all_match = false;
         }
      });

      return all_match;
   }
}