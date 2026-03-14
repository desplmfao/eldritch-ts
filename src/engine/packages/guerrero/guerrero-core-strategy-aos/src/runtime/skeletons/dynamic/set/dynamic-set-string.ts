'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/dynamic/set/dynamic-set-string.ts
 */

import type { IAllocator, IView, IViewConstructor, Pointer, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';
import type { IMemoryViews } from '@eldritch-engine/type-utils/guerrero/views';

import { hash_djb2 } from '@eldritch-engine/utils/hash';

import { POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { GUERRERO_SCHEMA_PLACEHOLDER } from '@eldritch-engine/guerrero-core/runtime/placeholder';

import { DynamicSet } from '@self/runtime/skeletons/dynamic/set/dynamic-set';
import { DynamicString } from '@self/runtime/skeletons/dynamic/dynamic-string';

export class DynamicSetString extends DynamicSet<string, DynamicString> {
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

   get z_$key_size(): number {
      return POINTER_SIZE;
   }

   get z_$key_alignment(): number {
      return POINTER_SIZE;
   }

   z_$hash_key(key: string): number {
      return hash_djb2(key);
   }

   z_$write_key_to_slot(views: IMemoryViews, offset: Pointer, value: string): void {
      this.z_$s_view.z_$byte_offset = offset;
      this.z_$s_view.value = value;
   }

   z_$are_keys_equal(key: string, slot_ptr: Pointer): boolean {
      this.z_$s_view.z_$byte_offset = slot_ptr;

      return this.z_$s_view.value === key;
   }

   z_$get_key_from_slot(slot_ptr: Pointer, slot_idx: number): string {
      this.z_$s_view.z_$byte_offset = slot_ptr;

      return this.z_$s_view.value;
   }

   z_$free_key_in_slot(slot_ptr: Pointer): void {
      this.z_$s_view.z_$byte_offset = slot_ptr;
      this.z_$s_view.free();
   }
}