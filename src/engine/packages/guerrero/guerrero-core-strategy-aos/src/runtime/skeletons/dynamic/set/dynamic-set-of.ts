'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/dynamic/set/dynamic-set-of.ts
 */

import type { IAllocator, IHashable, IView, IViewConstructor, Pointer, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';
import type { IMemoryViews } from '@eldritch-engine/type-utils/guerrero/views';

import { GUERRERO_SCHEMA_PLACEHOLDER } from '@eldritch-engine/guerrero-core/runtime/placeholder';

import { DynamicSet } from '@self/runtime/skeletons/dynamic/set/dynamic-set';

export class DynamicSetOf<V extends IView & IHashable & { z_$copy_from(source: V): void; free?(): void; }> extends DynamicSet<V, V> {
   static override readonly z_$schema: SchemaLayout = GUERRERO_SCHEMA_PLACEHOLDER;

   z_$scratch_view!: V;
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
      element_constructor: IViewConstructor<V>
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
         element_constructor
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

   get z_$s_view(): V {
      return this.z_$scratch_view;
   }

   get z_$key_size(): number {
      return this.__key_schema.total_size;
   }

   get z_$key_alignment(): number {
      return this.__key_schema.alignment;
   }

   z_$hash_key(key: V): number {
      return key.z_$hash();
   }

   z_$write_key_to_slot(views: IMemoryViews, offset: Pointer, value: V): void {
      this.z_$s_view.z_$byte_offset = offset;
      this.z_$s_view.z_$copy_from(value);
   }

   z_$are_keys_equal(key: V, slot_ptr: Pointer): boolean {
      this.z_$s_view.z_$byte_offset = slot_ptr;

      return key.z_$equals(this.z_$s_view);
   }

   z_$get_key_from_slot(slot_ptr: Pointer, slot_idx: number): V {
      let view = this.z_$view_cache[slot_idx];

      if (!view) {
         view = new this.__key_constructor(
            this.z_$allocator!.buffer,
            slot_ptr,
            this.z_$allocator,
            //
            undefined,
            undefined,
            //
            false
         );

         this.z_$view_cache[slot_idx] = view;
      } else {
         view.z_$byte_offset = slot_ptr;
      }

      return view;
   }

   z_$free_key_in_slot(slot_ptr: Pointer): void {
      this.z_$s_view.z_$byte_offset = slot_ptr;
      this.z_$s_view.free?.();
   }
}