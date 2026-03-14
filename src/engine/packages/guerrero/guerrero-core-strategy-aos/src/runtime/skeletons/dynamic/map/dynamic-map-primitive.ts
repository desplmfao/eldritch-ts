'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/dynamic/map/dynamic-map-primitive.ts
 */

import type { IAllocator, IView, IViewConstructor, Pointer } from '@eldritch-engine/type-utils/guerrero/index';
import type { IMemoryViews } from '@eldritch-engine/type-utils/guerrero/views';

import { DynamicMap } from '@self/runtime/skeletons/dynamic/map/dynamic-map';
import type { PrimitiveView } from '@self/runtime/skeletons/fixed/fixed-primitive';

export abstract class DynamicMapPrimitive<
   K_Public extends number | bigint | boolean,
   K_Internal extends PrimitiveView<K_Public>,
   V_Internal extends IView,
   V_Public
> extends DynamicMap<K_Public, V_Internal, V_Public> {
   readonly __key_constructor: IViewConstructor<K_Internal>;

   z_$scratch_key_view!: K_Internal;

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
      key_constructor: IViewConstructor<K_Internal>,
      value_constructor: IViewConstructor<V_Internal>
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

      this.__key_constructor = key_constructor;

      this.z_$scratch_key_view = new this.__key_constructor(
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

   get z_$s_key_view(): K_Internal {
      return this.z_$scratch_key_view;
   }

   z_$write_key_to_slot(
      views: IMemoryViews,
      offset: Pointer,
      value: K_Public
   ): void {
      this.z_$s_key_view.z_$byte_offset = offset;
      this.z_$s_key_view.value = value;
   }

   z_$are_keys_equal(
      key: K_Public,
      slot_ptr: Pointer
   ): boolean {
      this.z_$s_key_view.z_$byte_offset = slot_ptr;

      return this.z_$s_key_view.value === key;
   }

   z_$get_key_from_slot(
      slot_ptr: Pointer,
      slot_idx: number
   ): K_Public {
      this.z_$s_key_view.z_$byte_offset = slot_ptr;

      return this.z_$s_key_view.value;
   }

   z_$free_key_in_slot(slot_ptr: Pointer): void {
      // nop
   }
}