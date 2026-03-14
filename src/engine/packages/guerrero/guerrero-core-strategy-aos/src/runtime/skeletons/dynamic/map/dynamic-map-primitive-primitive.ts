'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/dynamic/map/dynamic-map-primitive-primitive.ts
 */

import type { Pointer, IAllocator, IViewConstructor, IView } from '@eldritch-engine/type-utils/guerrero/index';
import type { IMemoryViews } from '@eldritch-engine/type-utils/guerrero/views';

import { align_offset } from '@eldritch-engine/guerrero-core/layout/calculator';

import { DynamicMapPrimitive } from '@self/runtime/skeletons/dynamic/map/dynamic-map-primitive';
import type { PrimitiveView } from '@self/runtime/skeletons/fixed/fixed-primitive';

export abstract class DynamicMapPrimitivePrimitive<
   K_Public extends number | bigint | boolean,
   K_Internal extends PrimitiveView<K_Public>,
   V_Public extends number | bigint | boolean,
   V_Internal extends PrimitiveView<V_Public>
> extends DynamicMapPrimitive<K_Public, K_Internal, V_Internal, V_Public> {
   abstract get z_$value_size(): number;
   abstract get z_$value_alignment(): number;
   abstract z_$read_value(views: IMemoryViews, offset: Pointer): V_Public;
   abstract z_$write_value(views: IMemoryViews, offset: Pointer, value: V_Public): void;

   z_$scratch_val_view!: V_Internal;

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
         key_constructor,
         value_constructor
      );

      this.z_$scratch_val_view = new this.z_$value_constructor(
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

   get z_$s_val_view(): V_Internal {
      return this.z_$scratch_val_view;
   }

   z_$read_public_value_from_slot(
      slot_ptr: Pointer,
      slot_idx: number
   ): V_Public {
      const val_offset = align_offset(slot_ptr + this.z_$key_size, this.z_$value_alignment);

      return this.z_$read_value(this.z_$h_views, val_offset);
   }

   z_$write_public_value_to_slot(
      slot_ptr: Pointer,
      slot_idx: number,
      //
      value: V_Public
   ): void {
      const val_offset = align_offset(slot_ptr + this.z_$key_size, this.z_$value_alignment);

      this.z_$write_value(this.z_$h_views, val_offset, value);
   }

   z_$get_internal_value_view_from_slot(
      slot_ptr: Pointer,
      slot_idx: number,
      //
      is_new_instance: boolean
   ): V_Internal {
      const val_offset = align_offset(slot_ptr + this.z_$key_size, this.z_$value_alignment);

      return new this.z_$value_constructor(
         this.z_$allocator!.buffer,
         val_offset,
         this.z_$allocator,
         //
         undefined,
         undefined,
         //
         is_new_instance
      );
   }

   z_$free_value_in_slot(slot_ptr: Pointer): void {
      // nop
   }
}