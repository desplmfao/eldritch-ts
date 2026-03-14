'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/fixed/array/fixed-array-primitive.ts
 */

import type { Pointer, IViewConstructor, IView, IAllocator } from '@eldritch-engine/type-utils/guerrero/index';
import type { IGuerreroFixedArray } from '@eldritch-engine/type-utils/guerrero/interfaces';

import { FixedArray } from '@self/runtime/skeletons/fixed/array/fixed-array';
import type { PrimitiveView } from '@self/runtime/skeletons/fixed/fixed-primitive';

export abstract class FixedArrayPrimitive<
   P extends PrimitiveView<V>,
   V extends number | bigint | boolean,
   L extends number
//@ts-expect-error
> extends FixedArray<P, V, L> implements IGuerreroFixedArray<V, L> {
   z_$scratch_view!: P;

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
      element_constructor: IViewConstructor<P>,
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

   get z_$s_view(): P {
      return this.z_$scratch_view;
   }

   override get(index: number): V | undefined {
      if (
         index < 0
         || index >= this.length
      ) {
         return;
      }

      this.z_$s_view.z_$byte_offset = this.z_$byte_offset + (index * this.z_$value_schema.total_size);

      return this.z_$s_view.value;
   }

   override set(index: number, value: V): boolean {
      if (
         index < 0
         || index >= this.length
      ) {
         return false;
      }

      this.z_$s_view.z_$byte_offset = this.z_$byte_offset + (index * this.z_$value_schema.total_size);
      this.z_$s_view.value = value;

      return true;
   }

   override emplace(index?: number): V {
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

      return view.value;
   }

   override indexOf(search_element: V, from_index?: number): number {
      const start = Math.max(from_index ?? 0, 0);

      for (let i = start; i < this.length; i++) {
         if (this.get(i) === search_element) {
            return i;
         }
      }

      return -1;
   }

   override z_$copy_from(source: this | Iterable<V>): void {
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
         const val = this.get(i)!;

         let val_hash = 0;

         switch (typeof val) {
            case 'boolean': {
               val_hash = val ? 1 : 0;

               break;
            }

            case 'bigint': {
               val_hash = Number(val & 0xFFFFFFFFn) | 0;

               break;
            }

            default: {
               val_hash = Number(val) | 0;

               break;
            }
         }

         hash = (Math.imul(31, hash) + val_hash) | 0;
      }

      return hash;
   }

   override z_$equals(other: this | ArrayLike<V>): boolean {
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