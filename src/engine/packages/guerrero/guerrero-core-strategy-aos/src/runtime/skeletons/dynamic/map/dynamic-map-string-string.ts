'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/dynamic/map/dynamic-map-string-string.ts
 */

import type { IAllocator, Pointer, IViewConstructor, IView } from '@eldritch-engine/type-utils/guerrero/index';

import { align_offset } from '@eldritch-engine/guerrero-core/layout/calculator';
import { POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { DynamicMapString } from '@self/runtime/skeletons/dynamic/map/dynamic-map-string';
import { DynamicString } from '@self/runtime/skeletons/dynamic/dynamic-string';

export class DynamicMapStringString extends DynamicMapString<DynamicString, string> {
   z_$scratch_val_view!: DynamicString;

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

      this.z_$scratch_val_view = new DynamicString(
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

   get z_$s_val_view(): DynamicString {
      return this.z_$scratch_val_view;
   }

   get z_$value_size(): number {
      return POINTER_SIZE;
   }

   get z_$value_alignment(): number {
      return POINTER_SIZE;
   }

   z_$read_public_value_from_slot(
      slot_ptr: Pointer,
      slot_idx: number
   ): string {
      this.z_$s_val_view.z_$byte_offset = align_offset(slot_ptr + this.z_$key_size, POINTER_SIZE);

      return this.z_$s_val_view.value;
   }

   z_$write_public_value_to_slot(
      slot_ptr: Pointer,
      slot_idx: number,
      //
      value: string
   ): void {
      this.z_$s_val_view.z_$byte_offset = align_offset(slot_ptr + this.z_$key_size, POINTER_SIZE);
      this.z_$s_val_view.value = value;
   }

   z_$get_internal_value_view_from_slot(
      slot_ptr: Pointer,
      slot_idx: number,
      //
      is_new_instance: boolean
   ): DynamicString {
      const val_offset = align_offset(slot_ptr + this.z_$key_size, POINTER_SIZE);

      return new DynamicString(
         this.z_$allocator!.buffer,
         val_offset,
         this.z_$allocator!,
         //
         undefined,
         undefined,
         //
         is_new_instance
      );
   }

   z_$free_value_in_slot(slot_ptr: Pointer): void {
      this.z_$s_val_view.z_$byte_offset = align_offset(slot_ptr + this.z_$key_size, POINTER_SIZE);
      this.z_$s_val_view.free();
   }
}