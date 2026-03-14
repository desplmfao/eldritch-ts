'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/dynamic/array/dynamic-array-primitive.ts
 */

import type { Pointer, IViewConstructor, IView, IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { DynamicArray } from '@self/runtime/skeletons/dynamic/array/dynamic-array';
import type { PrimitiveView } from '@self/runtime/skeletons/fixed/fixed-primitive';

export abstract class DynamicArrayPrimitive<P extends PrimitiveView<V>, V extends number | bigint | boolean> extends DynamicArray<P, V> {
   z_$scratch_view!: P;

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
      value_constructor: IViewConstructor<P>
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
         value_constructor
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

   get z_$s_view(): P {
      return this.z_$scratch_view;
   }

   /** @internal */
   z_$get_element_view(index: number): P | undefined {
      if (
         index < 0
         || index >= this.length
      ) {
         return;
      }

      const elements_ptr = this.z_$get_elements_buffer_ptr();
      const stride = this.z_$value_schema.total_size;

      return new this.z_$value_constructor(
         this.z_$allocator!.buffer,
         elements_ptr + (index * stride),
         this.z_$allocator,
         //
         this.constructor as IViewConstructor,
         this.z_$control_block_ptr
      );
   }

   get(index: number): V | undefined {
      if (!this.has(index)) {
         return;
      }

      return this.z_$read_public(index);
   }

   set(index: number, value: V): boolean {
      if (index >= this.length) {
         this.length = index + 1;
      }

      this.z_$write_public(index, value);

      return true;
   }

   emplace(index?: number): V {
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

   z_$read_public(index: number): V | undefined {
      const elements_ptr = this.z_$get_elements_buffer_ptr();

      if (elements_ptr === 0) {
         return;
      }

      this.z_$s_view.z_$byte_offset = elements_ptr + (index * this.z_$value_schema.total_size);

      return this.z_$s_view.value;
   }

   z_$write_public(index: number, value: V): void {
      const elements_ptr = this.z_$get_elements_buffer_ptr();

      this.z_$s_view.z_$byte_offset = elements_ptr + (index * this.z_$value_schema.total_size);
      this.z_$s_view.value = value;
   }

   z_$free_element_at(index: number): void {
      // nop
   }

   z_$materialize_public(index: number): V {
      return this.z_$read_public(index)!;
   }

   z_$hash(): number {
      let hash = 17;

      for (let i = 0; i < this.length; i++) {
         const val = this.z_$read_public(i)!;
         const vh = typeof val === 'bigint'
            ? Number(val & 0xFFFFFFFFn)
            : Number(val);

         hash = (Math.imul(31, hash) + (vh | 0)) | 0;
      }

      return hash;
   }

   z_$equals(other: this | ArrayLike<V>): boolean {
      if (
         other == null
         || typeof other.length !== 'number'
      ) {
         return false;
      }

      if (this.length !== other.length) {
         return false;
      }

      const len = this.length;
      // @ts-expect-error
      const is_other_view = typeof other.get === 'function';

      for (let i = 0; i < len; i++) {
         const a = this.get(i);

         const b = is_other_view
            // @ts-expect-error
            ? other.get(i)
            : other[i];

         if (a !== b) {
            return false;
         }
      }

      return true;
   }
}