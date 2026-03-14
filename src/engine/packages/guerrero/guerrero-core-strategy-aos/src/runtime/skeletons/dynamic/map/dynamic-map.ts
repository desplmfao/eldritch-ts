'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/dynamic/map/dynamic-map.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { Pointer, IView, IViewConstructor, SchemaLayout, IAllocator } from '@eldritch-engine/type-utils/guerrero/index';
import type { IMemoryViews } from '@eldritch-engine/type-utils/guerrero/views';
import type { IGuerreroMap } from '@eldritch-engine/type-utils/guerrero/interfaces';
import { Struct } from '@eldritch-engine/type-utils/guerrero/struct';

import { NULLPTR } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';
import { align_offset } from '@eldritch-engine/guerrero-core/layout/calculator';

import { deep_hash } from '@eldritch-engine/utils/hash';

/** byte offset within the control block for the map's current element count */
export const OFFSET_COUNT = 0;
/** byte offset within the control block for the map's current bucket capacity */
export const OFFSET_CAPACITY = 4;
/** byte offset within the control block for the relative start of entry data */
export const OFFSET_DATA_START = 8;
/** byte offset within the control block for the size of a single key-value entry */
export const OFFSET_ENTRY_STRIDE = 12;
/** the base size of the map control block */
export const HEADER_SIZE = 16;

/** tag indicating an empty hash slot */
export const TAG_EMPTY = 0x00;
/** tag indicating a previously filled but now deleted hash slot */
export const TAG_DELETED = 0x80;

/** initial bucket count for new maps */
export const INITIAL_CAPACITY = 16;
/** load factor threshold for triggering a table grow/rehash */
export const LOAD_FACTOR = 0.6;

export abstract class DynamicMap<K, V_Internal extends IView, V_Public> extends Struct implements IGuerreroMap<K, V_Public> {
   static override z_$schema: SchemaLayout;

   readonly z_$value_constructor: IViewConstructor<V_Internal>;
   readonly z_$value_schema: SchemaLayout;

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
      value_constructor: IViewConstructor<V_Internal>,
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

      this.z_$value_constructor = value_constructor;
      this.z_$value_schema = this.z_$value_constructor.z_$schema;
   }

   get z_$h_views(): IMemoryViews {
      return this.z_$allocator!.views;
   }

   abstract get z_$key_size(): number;
   abstract get z_$key_alignment(): number;
   abstract z_$hash_key(key: K): number;
   abstract z_$write_key_to_slot(views: IMemoryViews, offset: Pointer, value: K): void;
   abstract z_$are_keys_equal(key: K, slot_ptr: Pointer): boolean;
   abstract z_$get_key_from_slot(slot_ptr: Pointer, slot_idx: number): K;
   abstract z_$free_key_in_slot(slot_ptr: Pointer): void;

   abstract z_$read_public_value_from_slot(slot_ptr: Pointer, slot_idx: number): V_Public;
   abstract z_$write_public_value_to_slot(slot_ptr: Pointer, slot_idx: number, value: V_Public): void;
   abstract z_$get_internal_value_view_from_slot(slot_ptr: Pointer, slot_idx: number, is_new_instance: boolean): V_Internal;
   abstract z_$free_value_in_slot(slot_ptr: Pointer): void;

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

   has(key: K): boolean {
      return this.z_$find_slot(key) !== -1;
   }

   get(key: K): V_Public | undefined {
      const idx = this.z_$find_slot(key);

      if (idx === -1) {
         return;
      }

      return this.z_$read_public_value_from_slot(this.z_$get_slot_ptr(idx, this.z_$control_block_ptr), idx);
   }

   set(key: K, value: V_Public): this {
      if (this.z_$control_block_ptr === NULLPTR) {
         this.z_$initialize_table(INITIAL_CAPACITY);
      }

      if ((this.size + 1) > (this.z_$capacity * LOAD_FACTOR)) {
         this.z_$grow();
      }

      const ctrl = this.z_$control_block_ptr;
      const hash = this.z_$hash_key(key);
      const idx = this.z_$find_or_prepare_insert_slot(key, hash, ctrl);

      /// #if IS_SAFETY_ENABLED
      if (idx === -1) {
         throw new Error('map full or corrupted; could not find insertion slot');
      }
      /// #endif

      const slot_ptr = this.z_$get_slot_ptr(idx, ctrl);

      const metadata_ptr = ctrl + HEADER_SIZE;
      const current_tag = this.z_$h_views.u8[metadata_ptr + idx];

      switch (current_tag) {
         case TAG_EMPTY:
         case TAG_DELETED: {
            this.z_$h_views.u8[metadata_ptr + idx] = this.z_$get_h2(hash);

            this.z_$write_key_to_slot(this.z_$h_views, slot_ptr, key);
            this.z_$set_size(this.size + 1, ctrl);

            break;
         }

         default: {
            this.z_$free_value_in_slot(slot_ptr);

            break;
         }
      }

      this.z_$write_public_value_to_slot(slot_ptr, idx, value);

      return this;
   }

   // @ts-expect-error
   emplace(key: K): V_Internal {
      if (this.z_$control_block_ptr === NULLPTR) {
         this.z_$initialize_table(INITIAL_CAPACITY);
      }

      if ((this.size + 1) > (this.z_$capacity * LOAD_FACTOR)) {
         this.z_$grow();
      }

      const ctrl = this.z_$control_block_ptr;
      const hash = this.z_$hash_key(key);
      const idx = this.z_$find_or_prepare_insert_slot(key, hash, ctrl);

      /// #if IS_SAFETY_ENABLED
      if (idx === -1) {
         throw new Error('map full or corrupted; could not find emplace slot');
      }
      /// #endif

      const slot_ptr = this.z_$get_slot_ptr(idx, ctrl);

      const metadata_ptr = ctrl + HEADER_SIZE;
      const current_tag = this.z_$h_views.u8[metadata_ptr + idx];

      switch (current_tag) {
         case TAG_EMPTY:
         case TAG_DELETED: {
            this.z_$h_views.u8[metadata_ptr + idx] = this.z_$get_h2(hash);

            this.z_$write_key_to_slot(this.z_$h_views, slot_ptr, key);
            this.z_$set_size(this.size + 1, ctrl);

            return this.z_$get_internal_value_view_from_slot(slot_ptr, idx, true);
         }

         default: {
            return this.z_$get_internal_value_view_from_slot(slot_ptr, idx, false);
         }
      }
   }

   delete(key: K): boolean {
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
      this.z_$free_value_in_slot(slot_ptr);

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
         const tag = this.z_$h_views.u8[metadata_ptr + i];

         switch (tag) {
            case TAG_EMPTY:
            case TAG_DELETED: {
               break;
            }

            default: {
               const slot_ptr = this.z_$get_slot_ptr(i, ptr);

               this.z_$free_key_in_slot(slot_ptr);
               this.z_$free_value_in_slot(slot_ptr);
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

   z_$find_slot(key: K): number {
      const ctrl = this.z_$control_block_ptr;

      if (ctrl === NULLPTR) {
         return -1;
      }

      return this.z_$find_slot_internal(key, this.z_$hash_key(key), ctrl);
   }

   z_$find_slot_internal(
      key: K,
      hash: number,
      ctrl: Pointer
   ): number {
      const cap = this.z_$h_views.u32[(ctrl + OFFSET_CAPACITY) >> 2]!;

      const metadata_ptr = ctrl + HEADER_SIZE;

      const mask = cap - 1;
      const h2 = this.z_$get_h2(hash);

      let idx = hash & mask;

      for (let i = 0; i < cap; i++) {
         const tag = this.z_$h_views.u8[metadata_ptr + idx]!;

         if (tag === TAG_EMPTY) {
            return -1;
         }

         if (tag === h2) {
            const slot_ptr = this.z_$get_slot_ptr(idx, ctrl);

            if (this.z_$are_keys_equal(key, slot_ptr)) {
               return idx;
            }
         }

         idx = (idx + 1) & mask;
      }

      return -1;
   }

   z_$find_or_prepare_insert_slot(
      key: K,
      hash: number,
      ctrl: Pointer
   ): number {
      const cap = this.z_$h_views.u32[(ctrl + OFFSET_CAPACITY) >> 2]!;

      const metadata_ptr = ctrl + HEADER_SIZE;
      const mask = cap - 1;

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
      const val_align = this.z_$value_schema.alignment;
      const key_align = this.z_$key_alignment;
      const max_align = Math.max(val_align, key_align, 8);

      const entry_stride = align_offset(this.z_$key_size, val_align) + this.z_$value_schema.total_size;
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

      logger.trace(`GROW map from ${old_cap} to ${new_cap}`);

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

   *entries(): IterableIterator<[K, V_Public]> {
      if (this.z_$control_block_ptr === NULLPTR) {
         return;
      }

      for (let i = 0; i < this.z_$capacity; i++) {
         const tag = this.z_$h_views.u8[(this.z_$control_block_ptr + HEADER_SIZE) + i];

         switch (tag) {
            case TAG_EMPTY:
            case TAG_DELETED: {
               break;
            }

            default: {
               const slot_ptr = this.z_$get_slot_ptr(i, this.z_$control_block_ptr);

               yield [
                  this.z_$get_key_from_slot(slot_ptr, i),
                  this.z_$read_public_value_from_slot(slot_ptr, i)
               ];
            }
         }
      }
   }

   [Symbol.iterator](): IterableIterator<[K, V_Public]> {
      return this.entries();
   }

   *keys(): IterableIterator<K> {
      if (this.z_$control_block_ptr === NULLPTR) {
         return;
      }

      const capacity = this.z_$h_views.u32[(this.z_$control_block_ptr + OFFSET_CAPACITY) >> 2]!;

      for (let i = 0; i < capacity; i++) {
         const tag = this.z_$h_views.u8[(this.z_$control_block_ptr + HEADER_SIZE) + i]!;

         switch (tag) {
            case TAG_EMPTY:
            case TAG_DELETED: {
               break;
            }

            default: {
               yield this.z_$get_key_from_slot(this.z_$get_slot_ptr(i, this.z_$control_block_ptr), i);
            }
         }
      }
   }

   *values(): IterableIterator<V_Public> {
      if (this.z_$control_block_ptr === NULLPTR) {
         return;
      }

      const capacity = this.z_$h_views.u32[(this.z_$control_block_ptr + OFFSET_CAPACITY) >> 2]!;

      for (let i = 0; i < capacity; i++) {
         const tag = this.z_$h_views.u8[(this.z_$control_block_ptr + HEADER_SIZE) + i];

         switch (tag) {
            case TAG_EMPTY:
            case TAG_DELETED: {
               break;
            }

            default: {
               yield this.z_$read_public_value_from_slot(this.z_$get_slot_ptr(i, this.z_$control_block_ptr), i);
            }
         }
      }
   }

   each(
      callback: (
         value: V_Public,
         key: K
      ) => void
   ): void {
      if (this.z_$control_block_ptr === NULLPTR) {
         return;
      }

      const capacity = this.z_$h_views.u32[(this.z_$control_block_ptr + OFFSET_CAPACITY) >> 2]!;

      for (let i = 0; i < capacity; i++) {
         const tag = this.z_$h_views.u8[this.z_$control_block_ptr + HEADER_SIZE + i];

         switch (tag) {
            case TAG_EMPTY:
            case TAG_DELETED: {
               break;
            }

            default: {
               const slot_ptr = this.z_$get_slot_ptr(i, this.z_$control_block_ptr);

               callback(
                  this.z_$read_public_value_from_slot(slot_ptr, i),
                  this.z_$get_key_from_slot(slot_ptr, i)
               );
            }
         }
      }
   }

   override z_$copy_from(
      source: this | Map<K, V_Public>
   ): void {
      this.clear();

      if (!source) {
         return;
      }

      if (source instanceof Map) {
         source.forEach((v, k) => {
            this.set(k, v);
         });
      } else {
         source.each((v, k) => {
            this.set(k, v);
         });
      }
   }

   z_$hash(): number {
      let hash = 17;

      this.each((v, k) => {
         const kh = deep_hash(k);

         const vh: number = (
            v
            // @ts-expect-error
            && typeof v.z_$hash === 'function'
         )
            // @ts-expect-error
            ? v.z_$hash()
            : deep_hash(v);

         hash = (hash ^ (kh ^ vh)) | 0;
      });

      return hash;
   }

   z_$equals(other: this | Map<K, V_Public>): boolean {
      if (this === other) {
         return true;
      };

      if (this.size !== other.size) {
         return false;
      }

      let all_match = true;

      this.each((value, key) => {
         if (!all_match) {
            return;
         }

         const other_val = other.get(key);

         if (other_val == null) {
            if (!other.has(key)) {
               all_match = false;

               return;
            }
         }

         const equals: boolean = (
            value
            // @ts-expect-error
            && typeof value.z_$equals === 'function'
         )
            // @ts-expect-error
            ? value.z_$equals(other_val)
            : (value === other_val);

         if (!equals) {
            all_match = false;
         }
      });

      return all_match;
   }
}