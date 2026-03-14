'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/dynamic/map/dynamic-map-primitive-of.ts
 */

import type { IView, Pointer, IAllocator, IViewConstructor } from '@eldritch-engine/type-utils/guerrero/index';

import { align_offset } from '@eldritch-engine/guerrero-core/layout/calculator';

import { DynamicMapPrimitive } from '@self/runtime/skeletons/dynamic/map/dynamic-map-primitive';
import type { PrimitiveView } from '@self/runtime/skeletons/fixed/fixed-primitive';

export abstract class DynamicMapPrimitiveOf<
   K_Public extends number | bigint | boolean,
   K_Internal extends PrimitiveView<K_Public>,
   V extends IView & { z_$copy_from(source: V): void; free?(): void; }
> extends DynamicMapPrimitive<K_Public, K_Internal, V, V> {
   z_$scratch_val_view!: V;
   z_$view_cache: (V | undefined)[] = [];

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
      value_constructor: IViewConstructor<V>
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

   get z_$s_val_view(): V {
      return this.z_$scratch_val_view;
   }

   z_$read_public_value_from_slot(
      slot_ptr: Pointer,
      slot_idx: number
   ): V {
      return this.z_$get_internal_value_view_from_slot(slot_ptr, slot_idx, false);
   }

   z_$write_public_value_to_slot(
      slot_ptr: Pointer,
      slot_idx: number,
      //
      value: V
   ): void {
      this.z_$s_val_view.z_$byte_offset = align_offset(slot_ptr + this.z_$key_size, this.z_$value_schema.alignment);
      this.z_$s_val_view.z_$copy_from(value);
   }

   z_$get_internal_value_view_from_slot(
      slot_ptr: Pointer,
      slot_idx: number,
      //
      is_new_instance: boolean
   ): V {
      const val_offset = align_offset(slot_ptr + this.z_$key_size, this.z_$value_schema.alignment);

      let view = this.z_$view_cache[slot_idx];

      if (!view) {
         view = new this.z_$value_constructor(
            this.z_$allocator!.buffer,
            val_offset,
            this.z_$allocator,
            //
            undefined,
            undefined,
            //
            is_new_instance
         );

         this.z_$view_cache[slot_idx] = view;
      } else {
         view.z_$byte_offset = val_offset;
      }

      return view;
   }

   z_$free_value_in_slot(slot_ptr: Pointer): void {
      this.z_$s_val_view.z_$byte_offset = align_offset(slot_ptr + this.z_$key_size, this.z_$value_schema.alignment);
      this.z_$s_val_view.free?.();
   }
}