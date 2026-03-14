'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/dynamic/array/dynamic-array-string.ts
 */

import type { IAllocator, IView, IViewConstructor, Pointer, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';

import { GUERRERO_SCHEMA_PLACEHOLDER } from '@eldritch-engine/guerrero-core/runtime/placeholder';

import { DynamicArray } from '@self/runtime/skeletons/dynamic/array/dynamic-array';
import { DynamicString } from '@self/runtime/skeletons/dynamic/dynamic-string';

import { hash_djb2 } from '@eldritch-engine/utils/hash';

export class DynamicArrayString extends DynamicArray<DynamicString, string> {
   static override readonly z_$schema: SchemaLayout = GUERRERO_SCHEMA_PLACEHOLDER;

   z_$scratch_view!: DynamicString;

   constructor(
      buffer: ArrayBufferLike,
      byte_offset: Pointer,
      allocator: IAllocator,
      //
      owner_constructor: IViewConstructor<IView> | undefined,
      owner_allocation_ptr: Pointer | undefined,
      //
      is_new_instance: boolean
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
         DynamicString
      );

      this.z_$scratch_view = new DynamicString(
         this.z_$allocator!.buffer,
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

   /** @internal */
   z_$get_element_view(index: number): DynamicString | undefined {
      if (
         index < 0
         || index >= this.length
      ) {
         return;
      }

      const elements_ptr = this.z_$get_elements_buffer_ptr();

      return new DynamicString(
         this.z_$allocator!.buffer,
         elements_ptr + (index * 4),
         this.z_$allocator!,
         //
         this.constructor as IViewConstructor,
         this.z_$control_block_ptr,
         //
         false
      );
   }

   get(index: number): string | undefined {
      if (!this.has(index)) {
         return;
      }

      return this.z_$read_public(index);
   }

   set(index: number, value: string): boolean {
      if (index >= this.length) {
         this.length = index + 1;
      }

      this.z_$write_public(index, value);

      return true;
   }

   emplace(index?: number): string {
      if (index == null) {
         const current_len = this.length;
         this.length = current_len + 1;

         return this.z_$read_public(current_len - 1)!;
      }

      if (index >= this.length) {
         this.length = index + 1;
      }

      return this.z_$read_public(index)!;
   }

   z_$read_public(index: number): string | undefined {
      const elements_ptr = this.z_$get_elements_buffer_ptr();

      if (elements_ptr === 0) {
         return;
      }

      this.z_$s_view.z_$byte_offset = elements_ptr + (index * 4);

      return this.z_$s_view.value;
   }

   z_$write_public(index: number, value: string): void {
      const elements_ptr = this.z_$get_elements_buffer_ptr();

      this.z_$s_view.z_$byte_offset = elements_ptr + (index * 4);
      this.z_$s_view.value = value;
   }

   z_$free_element_at(index: number): void {
      const elements_ptr = this.z_$get_elements_buffer_ptr();

      if (elements_ptr === 0) {
         return;
      }

      const element_offset = elements_ptr + (index * 4);
      this.z_$s_view.z_$byte_offset = element_offset;
      this.z_$s_view.free();

      this.z_$h_views.u32[element_offset >> 2] = 0;
   }

   z_$materialize_public(index: number): string {
      return this.z_$read_public(index)!;
   }

   z_$hash(): number {
      let hash = 17;

      for (let i = 0; i < this.length; i++) {
         hash = (Math.imul(31, hash) + hash_djb2(this.get(i) ?? "")) | 0;
      }

      return hash;
   }

   z_$equals(other: this | ArrayLike<string>): boolean {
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