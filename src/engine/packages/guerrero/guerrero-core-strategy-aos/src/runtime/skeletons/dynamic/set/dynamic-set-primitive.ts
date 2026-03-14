'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/dynamic/set/dynamic-set-primitive.ts
 */

import type { IAllocator, IView, IViewConstructor, Pointer } from '@eldritch-engine/type-utils/guerrero/index';
import type { IMemoryViews } from '@eldritch-engine/type-utils/guerrero/views';

import { DynamicSet } from '@self/runtime/skeletons/dynamic/set/dynamic-set';
import type { PrimitiveView } from '@self/runtime/skeletons/fixed/fixed-primitive';

export abstract class DynamicSetPrimitive<
   K_Public extends number | bigint | boolean,
   K_Internal extends PrimitiveView<K_Public>
> extends DynamicSet<K_Public, K_Internal> {
   z_$scratch_view!: K_Internal;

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
      key_constructor: IViewConstructor<K_Internal>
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
         key_constructor
      );

      this.z_$scratch_view = new this.__key_constructor(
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

   abstract z_$read_key(
      views: IMemoryViews,
      offset: Pointer
   ): K_Public;

   abstract z_$write_key(
      views: IMemoryViews,
      offset: Pointer,
      value: K_Public
   ): void;


   get z_$s_view(): K_Internal {
      return this.z_$scratch_view;
   }

   z_$write_key_to_slot(views: IMemoryViews, offset: Pointer, value: K_Public): void {
      this.z_$write_key(views, offset, value);
   }

   z_$are_keys_equal(key: K_Public, slot_ptr: Pointer): boolean {
      return this.z_$read_key(this.z_$h_views, slot_ptr) === key;
   }

   z_$get_key_from_slot(slot_ptr: Pointer, slot_idx: number): K_Public {
      return this.z_$read_key(this.z_$h_views, slot_ptr);
   }

   z_$free_key_in_slot(slot_ptr: Pointer): void {
      // nop
   }
}