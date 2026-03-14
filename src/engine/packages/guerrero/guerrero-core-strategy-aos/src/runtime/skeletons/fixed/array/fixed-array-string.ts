'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/fixed/array/fixed-array-string.ts
 */

import type { IAllocator, IView, IViewConstructor, Pointer } from '@eldritch-engine/type-utils/guerrero/index';
import type { IGuerreroFixedArray } from '@eldritch-engine/type-utils/guerrero/interfaces';

import { FixedArray } from '@self/runtime/skeletons/fixed/array/fixed-array';
import { DynamicString } from '@self/runtime/skeletons/dynamic/dynamic-string';

import { hash_djb2 } from '@eldritch-engine/utils/hash';

// @ts-expect-error
export class FixedArrayString<L extends number> extends FixedArray<DynamicString, string, L> implements IGuerreroFixedArray<string, L> {
   z_$scratch_view!: DynamicString;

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
      length: L,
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
         DynamicString,
         length
      );

      this.z_$scratch_view = new DynamicString(
         this.z_$buffer,
         0,
         this.z_$allocator!,
         //
         undefined,
         undefined,
         //
         false
      );
   }

   get z_$s_view(): DynamicString {
      return this.z_$scratch_view;
   }

   override get(index: number): string | undefined {
      const view = this.z_$get_element_view(index);

      return view?.value;
   }

   override set(index: number, value: string): boolean {
      const view = this.z_$get_element_view(index);

      if (view) {
         view.value = value;

         return true;
      }

      return false;
   }

   override emplace(index?: number): string {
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

   override indexOf(search_element: string, from_index?: number): number {
      const start = Math.max(from_index ?? 0, 0);

      for (let i = start; i < this.length; i++) {
         if (this.get(i) === search_element) {
            return i;
         }
      }

      return -1;
   }

   override z_$copy_from(source: this | Iterable<string>): void {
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
         this.z_$s_view.z_$byte_offset = this.z_$byte_offset + (i * 4);

         hash = (Math.imul(31, hash) + hash_djb2(this.z_$s_view.value)) | 0;
      }

      return hash;
   }

   override z_$equals(other: this | ArrayLike<string>): boolean {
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
         this.z_$s_view.z_$byte_offset = this.z_$byte_offset + (i * 4);

         const other_val = is_other_view
            // @ts-expect-error
            ? other.get(i)
            : other[i];

         if (this.z_$s_view.value !== other_val) {
            return false;
         }
      }

      return true;
   }
}