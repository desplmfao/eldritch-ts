'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/dynamic/array/dynamic-array-of.ts
 */

import type { Pointer, IView, IViewConstructor, IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { DynamicArray } from '@self/runtime/skeletons/dynamic/array/dynamic-array';

export class DynamicArrayOf<T extends IView & { z_$copy_from(source: T): void; free?(): void; }> extends DynamicArray<T, T> {
   z_$scratch_view!: T;
   z_$view_cache: (T | undefined)[] = [];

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
      element_constructor: IViewConstructor<T>
   ) {
      super(
         buffer,
         byte_offset,
         allocator,
         //
         owner_constructor,
         owner_allocation_ptr,
         //
         is_new_instance,
         //
         element_constructor
      );

      this.z_$scratch_view = new this.z_$value_constructor(
         this.z_$allocator!.buffer,
         0,
         this.z_$allocator,
         //
         undefined,
         undefined,
         //
         false
      );
   }

   get z_$s_view(): T {
      return this.z_$scratch_view;
   }

   /** @internal */
   z_$get_element_view(index: number): T | undefined {
      if (
         index < 0
         || index >= this.length
      ) {
         return;
      }

      const elements_ptr = this.z_$get_elements_buffer_ptr();
      const offset = elements_ptr + (index * this.z_$value_schema.total_size);

      let view = this.z_$view_cache[index];

      if (!view) {
         view = new this.z_$value_constructor(
            this.z_$allocator!.buffer,
            offset,
            this.z_$allocator,
            //
            this.constructor as IViewConstructor,
            this.z_$control_block_ptr
         );

         this.z_$view_cache[index] = view;
      } else {
         view.z_$byte_offset = offset;
      }

      return view;
   }

   get(index: number): T | undefined {
      if (!this.has(index)) {
         return;
      }

      return this.z_$read_public(index);
   }

   set(index: number, value: T): boolean {
      if (index >= this.length) {
         this.length = index + 1;
      }

      this.z_$write_public(index, value);

      return true;
   }

   emplace(index?: number): T {
      if (index == null) {
         const current_len = this.length;
         this.length = current_len + 1;

         return this.z_$read_public(current_len)!;
      }

      if (index >= this.length) {
         this.length = index + 1;
      }

      return this.z_$read_public(index)!;
   }

   z_$read_public(index: number): T | undefined {
      return this.z_$get_element_view(index);
   }

   z_$write_public(index: number, value: T): void {
      const elements_ptr = this.z_$get_elements_buffer_ptr();

      if (elements_ptr === 0) {
         return;
      }

      this.z_$s_view.z_$byte_offset = elements_ptr + (index * this.z_$value_schema.total_size);
      this.z_$s_view.z_$copy_from(value);
   }

   z_$free_element_at(index: number): void {
      const elements_ptr = this.z_$get_elements_buffer_ptr();

      if (elements_ptr === 0) {
         return;
      }

      const stride = this.z_$value_schema.total_size;
      const element_offset = elements_ptr + (index * stride);

      this.z_$s_view.z_$byte_offset = element_offset;
      this.z_$s_view.free?.();

      this.z_$h_views.u8.fill(0, element_offset, element_offset + stride);
   }

   z_$materialize_public(index: number): T {
      const source = this.z_$read_public(index)!;
      const new_instance = this.z_$allocator!.create(this.z_$value_constructor);

      new_instance.z_$copy_from(source);

      return new_instance;
   }

   override each(callback: (value: T, index: number) => void): void {
      const elements_ptr = this.z_$get_elements_buffer_ptr();

      for (let i = 0; i < this.length; i++) {
         this.z_$s_view.z_$byte_offset = elements_ptr + (i * this.z_$value_schema.total_size);

         callback(this.z_$s_view, i);
      }
   }

   override *values(): IterableIterator<T> {
      const elements_ptr = this.z_$get_elements_buffer_ptr();

      for (let i = 0; i < this.length; i++) {
         this.z_$s_view.z_$byte_offset = elements_ptr + (i * this.z_$value_schema.total_size);

         yield this.z_$s_view;
      }
   }

   override *entries(): IterableIterator<[number, T]> {
      const elements_ptr = this.z_$get_elements_buffer_ptr();

      for (let i = 0; i < this.length; i++) {
         this.z_$s_view.z_$byte_offset = elements_ptr + (i * this.z_$value_schema.total_size);

         yield [i, this.z_$s_view];
      }
   }

   z_$hash(): number {
      let hash = 17;

      const elements_ptr = this.z_$get_elements_buffer_ptr();

      if (elements_ptr === 0) {
         return hash;
      }

      for (let i = 0; i < this.length; i++) {
         this.z_$s_view.z_$byte_offset = elements_ptr + (i * this.z_$value_schema.total_size);

         // @ts-expect-error
         hash = (Math.imul(31, hash) + (this.z_$s_view.z_$hash?.() ?? 0)) | 0;
      }

      return hash;
   }

   z_$equals(other: this | ArrayLike<T>): boolean {
      if (
         other == null
         || typeof other.length !== 'number'
      ) {
         return false;
      }

      if (this.length !== other.length) {
         return false;
      }

      const elements_ptr = this.z_$get_elements_buffer_ptr();
      // @ts-expect-error
      const is_other_view = typeof other.get === 'function';

      for (let i = 0; i < this.length; i++) {
         this.z_$s_view.z_$byte_offset = elements_ptr + (i * this.z_$value_schema.total_size);

         const other_val = is_other_view
            // @ts-expect-error
            ? other.get(i)
            : other[i];

         if (
            !other_val
            // @ts-expect-error
            || !this.z_$s_view.z_$equals(other_val)
         ) {
            return false;
         }
      }

      return true;
   }
}