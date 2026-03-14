'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/fixed/array/fixed-array-of.ts
 */

import type { IView, Pointer, IViewConstructor, IHashable, IAllocator } from '@eldritch-engine/type-utils/guerrero/index';
import type { IGuerreroFixedArray } from '@eldritch-engine/type-utils/guerrero/interfaces';

import { FixedArray } from '@self/runtime/skeletons/fixed/array/fixed-array';

export class FixedArrayOf<
   T extends IView & { z_$copy_from(source: T): void; free?(): void; },
   L extends number
// @ts-expect-error
> extends FixedArray<T, T, L> implements IGuerreroFixedArray<T, L> {
   z_$scratch_view!: T;
   z_$view_cache: (T | undefined)[] = [];

   constructor(
      buffer: ArrayBufferLike,
      byte_offset: Pointer,
      allocator: IAllocator | undefined,
      //
      owner_constructor: IViewConstructor<IView> | undefined,
      owner_allocation_ptr: Pointer | undefined,
      //
      is_new_instance: boolean,
      //
      element_constructor: IViewConstructor<T>,
      length: L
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
         element_constructor,
         length
      );

      this.z_$scratch_view = new this.z_$value_constructor(
         this.z_$buffer,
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

   override get(index: number): T | undefined {
      if (
         index < 0
         || index >= this.length
      ) {
         return;
      }

      const offset = this.z_$byte_offset + (index * this.z_$value_schema.total_size);

      let view = this.z_$view_cache[index];

      if (!view) {
         view = new this.z_$value_constructor(
            this.z_$buffer,
            offset,
            this.z_$allocator,
            //
            this.constructor as IViewConstructor,
            this.z_$owner_allocation_ptr,
            //
            false
         );

         this.z_$view_cache[index] = view;
      } else {
         view.z_$byte_offset = offset;
      }

      return view;
   }

   override set(index: number, value: T): boolean {
      if (
         index < 0
         || index >= this.length
      ) {
         return false;
      }

      this.z_$s_view.z_$byte_offset = this.z_$byte_offset + (index * this.z_$value_schema.total_size);
      this.z_$s_view.z_$copy_from(value);

      return true;
   }

   override emplace(index?: number): T {
      /// #if IS_SAFETY_ENABLED
      if (index == null) {
         throw new Error('fixed arrays do not support push emplace; index is required');
      }
      /// #endif

      const view = this.z_$get_element_view(index);

      /// #if IS_SAFETY_ENABLED
      if (!view) {
         throw new Error(`index ${index} is out of bounds for fixed array of length ${this.length}`);
      }
      /// #endif

      return view;
   }

   override each(callback: (value: T, index: number) => void): void {
      for (let i = 0; i < this.length; i++) {
         this.z_$s_view.z_$byte_offset = this.z_$byte_offset + (i * this.z_$value_schema.total_size);

         callback(this.z_$s_view, i);
      }
   }

   override *values(): IterableIterator<T> {
      for (let i = 0; i < this.length; i++) {
         this.z_$s_view.z_$byte_offset = this.z_$byte_offset + (i * this.z_$value_schema.total_size);

         yield this.z_$s_view;
      }
   }

   override *entries(): IterableIterator<[number, T]> {
      for (let i = 0; i < this.length; i++) {
         this.z_$s_view.z_$byte_offset = this.z_$byte_offset + (i * this.z_$value_schema.total_size);

         yield [i, this.z_$s_view];
      }
   }

   override indexOf(search_element: T, from_index: number = 0): number {
      const has_equals = typeof (search_element as T & IHashable).z_$equals === 'function';
      const stride = this.z_$value_schema.total_size;

      for (let i = from_index; i < this.length; i++) {
         this.z_$s_view.z_$byte_offset = this.z_$byte_offset + (i * stride);

         if (has_equals) {
            if ((this.z_$s_view as unknown as IHashable).z_$equals(search_element as unknown as IHashable)) {
               return i;
            }
         } else {
            // check here?
         }
      }

      return -1;
   }

   override z_$copy_from(source: this | Iterable<T>): void {
      if (source == null) {
         return;
      }

      let i = 0;

      for (const value of source) {
         if (i >= this.length) {
            break;
         }

         this.set(i, value);

         i++;
      }
   }

   override z_$hash(): number {
      let hash = 17;

      for (let i = 0; i < this.length; i++) {
         this.z_$s_view.z_$byte_offset = this.z_$byte_offset + (i * this.z_$value_schema.total_size);

         const val_hash = (this.z_$s_view as unknown as IHashable).z_$hash?.() ?? 0;

         hash = (Math.imul(31, hash) + val_hash) | 0;
      }

      return hash;
   }

   override z_$equals(other: this | ArrayLike<T>): boolean {
      if (
         other == null
         || typeof other.length !== 'number'
      ) {
         return false;
      }

      if (this.length !== other.length) {
         return false;
      }

      // @ts-expect-error
      const is_other_view = typeof other.get === 'function';

      for (let i = 0; i < this.length; i++) {
         this.z_$s_view.z_$byte_offset = this.z_$byte_offset + (i * this.z_$value_schema.total_size);

         const other_val = is_other_view
            // @ts-expect-error
            ? other.get(i)
            : other[i];

         if (
            !other_val
            || !(this.z_$s_view as unknown as IHashable).z_$equals?.(other_val as unknown as IHashable)
         ) {
            return false;
         }
      }

      return true;
   }
}