'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/dynamic/array/dynamic-array-indexed-abstract.ts
 */

import type { Pointer, IView, IViewConstructor, IAllocator, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';
import type { IGuerreroArray } from '@eldritch-engine/type-utils/guerrero/interfaces';

import { NULLPTR } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';
import { GUERRERO_SCHEMA_PLACEHOLDER } from '@eldritch-engine/guerrero-core/runtime/placeholder';

import { DynamicArray } from '@self/runtime/skeletons/dynamic/array/dynamic-array';
import { DynamicArrayOf } from '@self/runtime/skeletons/dynamic/array/dynamic-array-of';
import { PointerView } from '@self/runtime/skeletons/fixed/pointer-view';

export abstract class DynamicArrayIndexedAbstract<T_Base extends IView> extends DynamicArray<PointerView, IGuerreroArray<T_Base>> {
   static override readonly z_$schema: SchemaLayout = GUERRERO_SCHEMA_PLACEHOLDER;

   z_$scratch_ptr_view: PointerView;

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
         PointerView
      );

      this.z_$scratch_ptr_view = new PointerView(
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

   abstract z_$get_registry(): (IViewConstructor<T_Base> | (() => IViewConstructor<T_Base>))[];

   get(index: number): IGuerreroArray<T_Base> | undefined {
      if (!this.has(index)) {
         return;
      }

      const registry = this.z_$get_registry();
      const entry = registry[index];

      if (entry == null) {
         return;
      }

      return this.z_$read_public(index);
   }

   set(index: number, value: IGuerreroArray<T_Base> | null | undefined): boolean {
      if (value == null) {
         return this.delete(index);
      }

      const dest = this.emplace(index);

      if (dest) {
         dest.z_$copy_from(value);

         return true;
      }

      return false;
   }

   emplace(index?: number): IGuerreroArray<T_Base> {
      /// #if IS_SAFETY_ENABLED
      if (index == null) {
         throw new Error('emplace() on abstract indexed arrays requires an index');
      }
      /// #endif

      const registry = this.z_$get_registry();
      const entry = registry[index];

      if (index >= this.length) {
         this.length = index + 1;
      }

      this.z_$scratch_ptr_view.z_$byte_offset = this.z_$get_elements_buffer_ptr() + (index * 4);
      let ptr = this.z_$scratch_ptr_view.value;

      if (ptr === NULLPTR) {
         ptr = this.z_$allocator!.allocate(12, this.constructor as IViewConstructor, this.z_$owner_allocation_ptr);

         this.z_$h_views.u32[(ptr + 0) >> 2] = 0;
         this.z_$h_views.u32[(ptr + 4) >> 2] = 0;
         this.z_$h_views.u32[(ptr + 8) >> 2] = NULLPTR;

         this.z_$scratch_ptr_view.value = ptr;
      }

      const ConcreteCtor = (
         typeof entry === 'function'
            // @ts-expect-error
            ? entry()
            : entry
      ) as IViewConstructor<T_Base>;

      // @ts-expect-error
      return new DynamicArrayOf(
         this.z_$allocator!.buffer,
         ptr,
         this.z_$allocator!,
         //
         this.constructor as IViewConstructor,
         this.z_$control_block_ptr,
         //
         false,
         // @ts-expect-error
         ConcreteCtor
      );
   }

   z_$read_public(index: number): IGuerreroArray<T_Base> | undefined {
      this.z_$scratch_ptr_view.z_$byte_offset = this.z_$get_elements_buffer_ptr() + (index * 4);
      const ptr = this.z_$scratch_ptr_view.value;

      if (ptr === NULLPTR) {
         return;
      }

      const registry = this.z_$get_registry();
      const entry = registry[index];

      if (entry == null) {
         return;
      }

      const ConcreteCtor = (
         typeof entry === 'function'
            // @ts-expect-error
            ? entry()
            : entry
      ) as IViewConstructor<T_Base>;

      // @ts-expect-error
      return new DynamicArrayOf(
         this.z_$allocator!.buffer,
         ptr,
         this.z_$allocator!,
         //
         this.constructor as IViewConstructor,
         this.z_$control_block_ptr,
         //
         false,
         // @ts-expect-error
         ConcreteCtor
      );
   }

   z_$write_public(index: number, value: IGuerreroArray<T_Base>): void {
      this.set(index, value);
   }

   override push(...values: IGuerreroArray<T_Base>[]): number {
      throw new Error('push() is not supported on abstract indexed arrays. use set(index, value) to preserve type mapping');
   }

   override z_$copy_from(source: this | Iterable<IGuerreroArray<T_Base>>): void {
      this.clear();

      if (source == null) {
         return;
      }

      // TODO: make it so that we don't have to do the instanceof check 
      if (source instanceof DynamicArray) {
         for (let i = 0; i < source.length; i++) {
            const val = source.get(i);

            if (val != null) {
               this.set(i, val);
            }
         }
      } else {
         // @ts-expect-error
         for (let i = 0; i < source.length; i++) {
            // @ts-expect-error
            const val = source[i];

            if (val != null) {
               this.set(i, val);
            }
         }
      }
   }

   z_$free_element_at(index: number): void {
      this.z_$scratch_ptr_view.z_$byte_offset = this.z_$get_elements_buffer_ptr() + (index * 4);
      const ptr = this.z_$scratch_ptr_view.value;

      if (ptr === NULLPTR) {
         return;
      }

      const arr = this.z_$read_public(index);

      if (arr) {
         arr.free();
         this.z_$allocator!.free(ptr);
         this.z_$scratch_ptr_view.value = NULLPTR;
      }
   }

   // TODO: implement this later?
   z_$hash(): number {
      return 0;
   }

   z_$equals(other: this): boolean {
      return false;
   }
}