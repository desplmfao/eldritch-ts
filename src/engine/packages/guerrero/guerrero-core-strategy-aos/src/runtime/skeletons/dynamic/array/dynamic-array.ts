'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/dynamic/array/dynamic-array.ts
 */

import type { Pointer, IView, SchemaLayout, IViewConstructor, IAllocator } from '@eldritch-engine/type-utils/guerrero/index';
import type { IMemoryViews } from '@eldritch-engine/type-utils/guerrero/views';
import type { IGuerreroArray } from '@eldritch-engine/type-utils/guerrero/interfaces';
import { Struct } from '@eldritch-engine/type-utils/guerrero/struct';

import { NULLPTR } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

/** byte offset within the control block for the array's current element count */
export const OFFSET_LENGTH = 0;
/** byte offset within the control block for the array's current capacity */
export const OFFSET_CAPACITY = 4;
/** byte offset within the control block for the pointer to the element storage */
export const OFFSET_ELEMENTS_PTR = 8;
/** the size of the control block header */
export const CONTROL_BLOCK_SIZE = 12;

export abstract class DynamicArray<T_Internal extends IView, T_Public> extends Struct implements IGuerreroArray<T_Public> {
   static override z_$schema: SchemaLayout;

   readonly z_$value_constructor: IViewConstructor<T_Internal>;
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
      value_constructor: IViewConstructor<T_Internal>
   ) {
      /// #if IS_SAFETY_ENABLED
      if (
         !value_constructor
         || !value_constructor.z_$schema
      ) {
         throw new Error(`value_constructor is invalid or missing z_$schema`);
      }
      /// #endif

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
      this.z_$value_schema = value_constructor.z_$schema;
   }

   [n: number]: T_Public | undefined;

   get z_$h_views(): IMemoryViews {
      return this.z_$allocator!.views;
   }

   abstract get(index: number): T_Public | undefined;
   abstract set(index: number, value: T_Public): boolean;
   abstract emplace(index?: number, ctor_hint?: any): T_Public;

   /** @internal */
   abstract z_$get_element_view(index: number): T_Internal | undefined;
   /** @internal */
   abstract z_$read_public(index: number): T_Public | undefined;
   /** @internal */
   abstract z_$write_public(index: number, value: T_Public): void;
   /** @internal */
   abstract z_$free_element_at(index: number): void;
   /** @internal */
   abstract z_$materialize_public(index: number): T_Public;

   /** @internal */
   z_$push_new_slot(): T_Internal {
      const current_len = this.length;

      this.length = current_len + 1;

      return this.z_$get_element_view(current_len)!;
   }

   get length(): number {
      const ptr = this.z_$control_block_ptr;

      if (ptr === NULLPTR) {
         return 0;
      }

      return this.z_$h_views.u32[(ptr + OFFSET_LENGTH) >> 2]!;
   }

   set length(new_length: number) {
      const current_length = this.length;

      if (new_length === current_length) {
         return;
      }

      if (new_length < current_length) {
         for (let i = new_length; i < current_length; i++) {
            this.z_$free_element_at(i);
         }

         this.z_$set_length(new_length);
      } else {
         if (new_length > this.z_$capacity) {
            this.z_$grow(new_length);
         }

         const elements_ptr = this.z_$get_elements_buffer_ptr();
         const stride = this.z_$value_schema.total_size;

         if (
            elements_ptr !== NULLPTR
            && stride > 0
         ) {
            const start = elements_ptr + (current_length * stride);
            const bytes = (new_length - current_length) * stride;

            this.z_$h_views.u8.fill(0, start, start + bytes);
         }

         this.z_$set_length(new_length);
      }
   }

   get z_$capacity(): number {
      const ptr = this.z_$control_block_ptr;

      if (ptr === NULLPTR) {
         return 0;
      }

      return this.z_$h_views.u32[(ptr + OFFSET_CAPACITY) >> 2]!;
   }

   get z_$control_block_ptr(): Pointer {
      return this.z_$views.u32[this.z_$byte_offset >> 2]!!;
   }

   set z_$control_block_ptr(ptr: Pointer) {
      this.z_$views.u32[this.z_$byte_offset >> 2] = ptr;
   }

   push(...values: T_Public[]): number {
      const current_len = this.length;
      const new_len = current_len + values.length;

      if (new_len > this.z_$capacity) {
         this.z_$grow(new_len);
      }

      for (let i = 0; i < values.length; i++) {
         const idx = current_len + i;

         this.z_$set_length(idx + 1);
         this.z_$write_public(idx, values[i]!);
      }

      return this.length;
   }

   pop(): T_Public | undefined {
      const len = this.length;

      if (len === 0) {
         return;
      }

      const val = this.z_$materialize_public(len - 1);

      this.z_$free_element_at(len - 1);
      this.z_$set_length(len - 1);

      return val;
   }

   splice(start: number, delete_count?: number, ...items: T_Public[]): T_Public[] {
      const len = this.length;

      const actual_start = start < 0 ? Math.max(len + start, 0) : Math.min(start, len);
      const actual_delete_count = Math.min(Math.max(delete_count ?? (len - actual_start), 0), len - actual_start);

      const insert_count = items.length;
      const removed: T_Public[] = [];

      for (let i = 0; i < actual_delete_count; i++) {
         removed.push(this.z_$materialize_public(actual_start + i));
      }

      for (let i = 0; i < actual_delete_count; i++) {
         this.z_$free_element_at(actual_start + i);
      }

      const new_len = len - actual_delete_count + insert_count;

      if (new_len > this.z_$capacity) {
         this.z_$grow(new_len);
      }

      const elements_ptr = this.z_$get_elements_buffer_ptr();
      const stride = this.z_$value_schema.total_size;

      if (stride > 0) {
         const tail_count = len - (actual_start + actual_delete_count);

         if (tail_count > 0) {
            this.z_$move_memory(
               elements_ptr,
               stride,
               //
               actual_start + actual_delete_count,
               actual_start + insert_count,
               //
               tail_count
            );
         }

         if (new_len < len) {
            const clear_start = elements_ptr + (new_len * stride);
            const clear_bytes = (len - new_len) * stride;

            this.z_$h_views.u8.fill(0, clear_start, clear_start + clear_bytes);
         }

         if (insert_count > actual_delete_count) {
            const gap_start = elements_ptr + (actual_start * stride);
            const gap_bytes = insert_count * stride;

            this.z_$h_views.u8.fill(0, gap_start, gap_start + gap_bytes);
         }
      }

      this.z_$set_length(new_len);

      for (let i = 0; i < insert_count; i++) {
         this.z_$write_public(actual_start + i, items[i]!);
      }

      return removed;
   }

   indexOf(search_element: T_Public, from_index?: number): number {
      const len = this.length;

      for (let i = from_index ?? 0; i < len; i++) {
         const val = this.z_$read_public(i);

         if (val === search_element) {
            return i;
         }

         if (
            val != null
            && typeof val === 'object'
            && 'z_$equals' in val
            // @ts-expect-error
            && val.z_$equals(search_element)
         ) {
            return i;
         }
      }
      return -1;
   }

   includes(search_element: T_Public, from_index?: number): boolean {
      return this.indexOf(search_element, from_index) !== -1;
   }

   has(index: number): boolean {
      return index >= 0
         && index < this.length;
   }

   delete(index: number): boolean {
      if (!this.has(index)) {
         return false;
      }

      this.splice(index, 1);

      return true;
   }

   clear(): void {
      const len = this.length;

      for (let i = 0; i < len; i++) {
         this.z_$free_element_at(i);
      }

      this.z_$set_length(0);
   }

   override free(): void {
      const ptr = this.z_$control_block_ptr;

      if (ptr === NULLPTR) {
         return;
      }

      this.clear();

      const elements_ptr = this.z_$get_elements_buffer_ptr();

      if (
         elements_ptr !== NULLPTR
         && this.z_$value_schema.total_size > 0
      ) {
         this.z_$allocator!.free(elements_ptr);
      }

      this.z_$allocator!.free(ptr);
      this.z_$control_block_ptr = NULLPTR;
   }

   override z_$copy_from(source: this | Iterable<T_Public>): void {
      this.clear();

      if (source == null) {
         return;
      }

      if (
         // @ts-expect-error
         typeof source.each === 'function'
      ) {
         // @ts-expect-error
         source.each((val: T_Public) => {
            if (val != null) {
               this.push(val);
            }
         });
      } else if (Symbol.iterator in source) {
         for (const val of (source as Iterable<T_Public>)) {
            if (val != null) {
               this.push(val);
            }
         }
      }
   }

   each(callback: (value: T_Public, index: number) => void): void {
      const len = this.length;

      for (let i = 0; i < len; i++) {
         callback(this.z_$read_public(i)!, i);
      }
   }

   *[Symbol.iterator](): IterableIterator<T_Public> {
      const len = this.length;

      for (let i = 0; i < len; i++) {
         yield this.z_$read_public(i)!;
      }
   }

   *entries(): IterableIterator<[number, T_Public]> {
      const len = this.length;

      for (let i = 0; i < len; i++) {
         yield [i, this.z_$read_public(i)!];
      }
   }

   *keys(): IterableIterator<number> {
      const len = this.length;

      for (let i = 0; i < len; i++) {
         yield i;
      }
   }

   *values(): IterableIterator<T_Public> {
      yield* this[Symbol.iterator]();
   }

   z_$set_length(new_length: number): void {
      const ptr = this.z_$control_block_ptr;

      if (ptr === NULLPTR) {
         return;
      }

      this.z_$h_views.u32[(ptr + OFFSET_LENGTH) >> 2] = new_length;
   }

   z_$get_elements_buffer_ptr(): Pointer {
      const ptr = this.z_$control_block_ptr;

      if (ptr === NULLPTR) {
         return NULLPTR;
      }

      return this.z_$h_views.u32[(ptr + OFFSET_ELEMENTS_PTR) >> 2]!;
   }

   z_$grow(min_capacity?: number): void {
      let new_cap = Math.max(4, this.z_$capacity * 2);

      if (min_capacity != null) {
         new_cap = Math.max(new_cap, min_capacity);
      }

      const stride = this.z_$value_schema.total_size;
      const old_elements_ptr = this.z_$get_elements_buffer_ptr();

      if (this.z_$control_block_ptr === NULLPTR) {
         this.z_$control_block_ptr = this.z_$allocator!.allocate(CONTROL_BLOCK_SIZE, this.constructor as IViewConstructor, this.z_$owner_allocation_ptr);
         this.z_$set_length(0);
      }

      const new_elements_ptr = this.z_$allocator!.allocate(new_cap * stride, this.constructor as IViewConstructor, this.z_$owner_allocation_ptr);

      if (
         old_elements_ptr !== NULLPTR
         && stride > 0
      ) {
         const bytes = this.length * stride;

         this.z_$h_views.u8.copyWithin(new_elements_ptr, old_elements_ptr, old_elements_ptr + bytes);

         this.z_$allocator!.free(old_elements_ptr);
      }

      this.z_$h_views.u32[(this.z_$control_block_ptr + OFFSET_CAPACITY) >> 2] = new_cap;
      this.z_$h_views.u32[(this.z_$control_block_ptr + OFFSET_ELEMENTS_PTR) >> 2] = new_elements_ptr;
   }

   z_$move_memory(
      ptr: Pointer,
      stride: number,
      src_idx: number,
      dst_idx: number,
      count: number
   ): void {
      if (
         count <= 0
         || stride === 0
      ) {
         return;
      }

      const target_offset = ptr + (dst_idx * stride);
      const source_offset = ptr + (src_idx * stride);
      const bytes_to_copy = count * stride;

      this.z_$h_views.u8.copyWithin(target_offset, source_offset, source_offset + bytes_to_copy);
   }
}