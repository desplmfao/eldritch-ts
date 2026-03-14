'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/dynamic/array/dynamic-array-abstract.ts
 */

import type { Pointer, IView, IViewConstructor, IAllocator, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';

import { NULLPTR } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';
import { GUERRERO_SCHEMA_PLACEHOLDER } from '@eldritch-engine/guerrero-core/runtime/placeholder';

import { DynamicArray } from '@self/runtime/skeletons/dynamic/array/dynamic-array';
import { PointerView } from '@self/runtime/skeletons/fixed/pointer-view';

export abstract class DynamicArrayAbstract<T_Base extends IView & { z_$copy_from(s: T_Base): void; }> extends DynamicArray<PointerView, T_Base> {
   static override readonly z_$schema: SchemaLayout = GUERRERO_SCHEMA_PLACEHOLDER;

   z_$scratch_ptr_view: PointerView;
   z_$view_cache: (T_Base | undefined)[] = [];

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

   abstract z_$get_registry(): (new (...args: any[]) => T_Base)[];

   z_$get_transient_view_from_ptr(
      ptr: Pointer,
      index: number
   ): T_Base | undefined {
      if (ptr === NULLPTR) {
         return;
      }

      const type_id = this.z_$h_views.u16[ptr >> 1]!;

      const registry = this.z_$get_registry();
      const entry = registry[type_id];

      const ViewCtor = (
         typeof entry === 'function'
            // @ts-expect-error
            ? entry()
            : entry
      ) as IViewConstructor<T_Base>;

      let view = this.z_$view_cache[index];

      if (
         !view
         || view.constructor !== ViewCtor
      ) {
         view = new ViewCtor(this.z_$allocator!.buffer, 0, this.z_$allocator);

         this.z_$view_cache[index] = view;
      }

      const payload_offset = (2 + (ViewCtor.z_$schema.alignment - 1)) & ~(ViewCtor.z_$schema.alignment - 1);

      view.z_$byte_offset = ptr + payload_offset;

      return view;
   }

   override each(callback: (value: T_Base, index: number) => void): void {
      const elements_ptr = this.z_$get_elements_buffer_ptr();

      for (let i = 0; i < this.length; i++) {
         this.z_$scratch_ptr_view.z_$byte_offset = elements_ptr + (i * 4);

         if (this.z_$scratch_ptr_view.value !== NULLPTR) {
            callback(
               this.z_$get_transient_view_from_ptr(this.z_$scratch_ptr_view.value, i)!,
               i
            );
         }
      }
   }

   override *values(): IterableIterator<T_Base> {
      const elements_ptr = this.z_$get_elements_buffer_ptr();

      for (let i = 0; i < this.length; i++) {
         this.z_$scratch_ptr_view.z_$byte_offset = elements_ptr + (i * 4);

         if (this.z_$scratch_ptr_view.value !== NULLPTR) {
            yield this.z_$get_transient_view_from_ptr(this.z_$scratch_ptr_view.value, i)!;
         }
      }
   }

   override *entries(): IterableIterator<[number, T_Base]> {
      const elements_ptr = this.z_$get_elements_buffer_ptr();

      for (let i = 0; i < this.length; i++) {
         this.z_$scratch_ptr_view.z_$byte_offset = elements_ptr + (i * 4);

         if (this.z_$scratch_ptr_view.value !== NULLPTR) {
            yield [
               i,
               this.z_$get_transient_view_from_ptr(this.z_$scratch_ptr_view.value, i)!
            ];
         }
      }
   }

   get(index: number): T_Base | undefined {
      if (!this.has(index)) {
         return;
      }

      return this.z_$read_public(index);
   }

   set(index: number, value: T_Base): boolean {
      if (index >= this.length) {
         this.length = index + 1;
      }

      this.z_$write_public(index, value);

      return true;
   }

   emplace(index?: number, ctor_hint?: IViewConstructor<T_Base>): T_Base {
      const idx = index ?? this.length;

      if (idx >= this.length) {
         this.length = idx + 1;
      }

      const ptr_offset = this.z_$get_elements_buffer_ptr() + (idx * 4);
      this.z_$scratch_ptr_view.z_$byte_offset = ptr_offset;
      const existing_ptr = this.z_$scratch_ptr_view.value;

      const registry = this.z_$get_registry();

      if (existing_ptr !== NULLPTR) {
         const type_id = this.z_$h_views.u16[existing_ptr >> 1]!;

         const ViewCtor = (
            typeof registry[type_id] === 'function'
               // @ts-expect-error
               ? registry[type_id]()
               : registry[type_id]
         ) as IViewConstructor<T_Base>;

         const payload_offset = (2 + (ViewCtor.z_$schema.alignment - 1)) & ~(ViewCtor.z_$schema.alignment - 1);

         return new ViewCtor(this.z_$allocator!.buffer, existing_ptr + payload_offset, this.z_$allocator);
      }

      const type_id = registry
         .findIndex((entry) => (
            typeof entry === 'function'
               // @ts-expect-error
               ? entry()
               : entry
         ) === ctor_hint);

      const payload_schema = ctor_hint!.z_$schema;
      const payload_offset = (2 + (payload_schema.alignment - 1)) & ~(payload_schema.alignment - 1);
      const total_size = payload_offset + payload_schema.total_size;

      const new_ptr = this.z_$allocator!.allocate(total_size, this.constructor as IViewConstructor, this.z_$owner_allocation_ptr);
      this.z_$h_views.u16[new_ptr >> 1] = type_id;
      this.z_$scratch_ptr_view.value = new_ptr;

      const view = new ctor_hint!(this.z_$allocator!.buffer, new_ptr + payload_offset, this.z_$allocator);
      this.z_$view_cache[idx] = view;

      return view;
   }

   z_$read_public(index: number): T_Base | undefined {
      this.z_$scratch_ptr_view.z_$byte_offset = this.z_$get_elements_buffer_ptr() + (index * 4);

      return this.z_$get_transient_view_from_ptr(this.z_$scratch_ptr_view.value, index);
   }

   z_$write_public(index: number, value: T_Base): void {
      this.z_$free_element_at(index);

      if (value == null) {
         return;
      }

      const view = this.emplace(index, value.constructor as IViewConstructor<T_Base>);
      view.z_$copy_from(value);
   }

   z_$free_element_at(index: number): void {
      this.z_$scratch_ptr_view.z_$byte_offset = this.z_$get_elements_buffer_ptr() + (index * 4);
      const ptr = this.z_$scratch_ptr_view.value;

      if (ptr === NULLPTR) {
         return;
      }

      const type_id = this.z_$h_views.u16[ptr >> 1]!;
      const registry = this.z_$get_registry();

      const ViewCtor = (
         typeof registry[type_id] === 'function'
            // @ts-expect-error
            ? registry[type_id]()
            : registry[type_id]
      ) as IViewConstructor<T_Base>;

      const payload_offset = (2 + (ViewCtor.z_$schema.alignment - 1)) & ~(ViewCtor.z_$schema.alignment - 1);

      const temp_view = new ViewCtor(this.z_$allocator!.buffer, ptr + payload_offset, this.z_$allocator);

      temp_view.free?.();
      this.z_$allocator!.free(ptr);
      this.z_$scratch_ptr_view.value = NULLPTR;
   }

   z_$hash(): number {
      let hash = 17;

      this.each((val) => {
         hash = (Math.imul(31, hash) + ((val as any).z_$hash?.() ?? 0)) | 0;
      });

      return hash;
   }

   z_$equals(other: this | ArrayLike<T_Base>): boolean {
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

         if (!a || !b) {
            if (a !== b) {
               return false;
            }

            continue;
         }

         // @ts-expect-error
         if (!a.z_$equals(b)) {
            return false;
         }
      }

      return true;
   }
}