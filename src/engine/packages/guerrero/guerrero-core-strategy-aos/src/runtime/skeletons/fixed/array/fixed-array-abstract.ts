'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/fixed/array/fixed-array-abstract.ts
 */

import type { Pointer, IView, IViewConstructor, IAllocator, SchemaLayout, IHashable } from '@eldritch-engine/type-utils/guerrero/index';
import type { IGuerreroFixedArray } from '@eldritch-engine/type-utils/guerrero/interfaces';

import { NULLPTR } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';
import { GUERRERO_SCHEMA_PLACEHOLDER } from '@eldritch-engine/guerrero-core/runtime/placeholder';

import { FixedArray } from '@self/runtime/skeletons/fixed/array/fixed-array';
import { PointerView } from '@self/runtime/skeletons/fixed/pointer-view';

// @ts-expect-error
export abstract class FixedArrayAbstract<T_Base extends IView & { z_$copy_from(s: T_Base): void; }, L extends number> extends FixedArray<PointerView, T_Base, L> implements IGuerreroFixedArray<T_Base, L> {
   static override readonly z_$schema: SchemaLayout = GUERRERO_SCHEMA_PLACEHOLDER;

   z_$scratch_ptr_view: PointerView;
   z_$view_cache: (T_Base | undefined)[] = [];

   constructor(
      buffer: ArrayBufferLike,
      byte_offset: Pointer,
      allocator: IAllocator | undefined,
      //
      owner_constructor: IViewConstructor<IView> | undefined,
      owner_allocation_ptr: Pointer | undefined,
      //
      is_new_instance: boolean,
      //
      length: L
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
         PointerView,
         length
      );

      this.z_$scratch_ptr_view = new PointerView(
         this.z_$buffer,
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

   z_$get_transient_view_from_ptr(ptr: Pointer, index: number): T_Base | undefined {
      if (ptr === NULLPTR) {
         return;
      }

      const type_id = this.z_$allocator!.views.u16[ptr >> 1]!;

      const registry = this.z_$get_registry();
      const entry = registry[type_id];

      const ViewCtor = (
         typeof entry === 'function'
            ? (entry as Function)()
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
      for (let i = 0; i < this.length; i++) {
         this.z_$scratch_ptr_view.z_$byte_offset = this.z_$byte_offset + (i * 4);

         if (this.z_$scratch_ptr_view.value !== NULLPTR) {
            callback(this.z_$get_transient_view_from_ptr(this.z_$scratch_ptr_view.value, i)!, i);
         }
      }
   }

   override *values(): IterableIterator<T_Base> {
      for (let i = 0; i < this.length; i++) {
         this.z_$scratch_ptr_view.z_$byte_offset = this.z_$byte_offset + (i * 4);

         if (this.z_$scratch_ptr_view.value !== NULLPTR) {
            yield this.z_$get_transient_view_from_ptr(this.z_$scratch_ptr_view.value, i)!;
         }
      }
   }

   override *entries(): IterableIterator<[number, T_Base]> {
      for (let i = 0; i < this.length; i++) {
         this.z_$scratch_ptr_view.z_$byte_offset = this.z_$byte_offset + (i * 4);

         if (this.z_$scratch_ptr_view.value !== NULLPTR) {
            yield [
               i,
               this.z_$get_transient_view_from_ptr(this.z_$scratch_ptr_view.value, i)!
            ];
         }
      }
   }

   override get(index: number): T_Base | undefined {
      this.z_$scratch_ptr_view.z_$byte_offset = this.z_$byte_offset + (index * 4);

      return this.z_$get_transient_view_from_ptr(this.z_$scratch_ptr_view.value, index);
   }

   override set(index: number, value: T_Base): boolean {
      this.z_$scratch_ptr_view.z_$byte_offset = this.z_$byte_offset + (index * 4);

      if (this.z_$scratch_ptr_view.value !== NULLPTR) {
         const old_obj = this.get(index);

         old_obj?.free?.();

         this.z_$allocator!.free(this.z_$scratch_ptr_view.value);
         this.z_$scratch_ptr_view.value = NULLPTR;
      }

      if (value == null) {
         return true;
      }

      const registry = this.z_$get_registry();

      const type_id = registry.findIndex((entry) => {
         const ctor = typeof entry === 'function'
            ? (entry as Function)()
            : entry;

         return ctor === value.constructor;
      });

      /// #if IS_SAFETY_ENABLED
      if (type_id === -1) {
         throw new Error(`class ${value.constructor.name} is not a registered subclass`);
      }
      /// #endif

      const payload_schema = (value.constructor as IViewConstructor).z_$schema;
      const payload_alignment = payload_schema.alignment;
      const payload_offset = (2 + (payload_alignment - 1)) & ~(payload_alignment - 1);
      const total_size = payload_offset + payload_schema.total_size;

      const new_ptr = this.z_$allocator!.allocate(total_size, this.constructor as IViewConstructor, this.z_$owner_allocation_ptr);
      this.z_$allocator!.views.u16[new_ptr >> 1] = type_id;

      // @ts-expect-error
      const temp_view = new value.constructor(
         this.z_$allocator!.buffer,
         new_ptr + payload_offset,
         this.z_$allocator!
      );

      temp_view.z_$copy_from(value);

      this.z_$scratch_ptr_view.value = new_ptr;

      return true;
   }

   override emplace(index?: number, ctor_hint?: IViewConstructor<T_Base>): T_Base {
      /// #if IS_SAFETY_ENABLED
      if (index == null) {
         throw new Error('fixed arrays do not support push emplace; index is required');
      }
      /// #endif

      this.z_$scratch_ptr_view.z_$byte_offset = this.z_$byte_offset + (index! * 4);
      const ptr = this.z_$scratch_ptr_view.value;

      if (ptr !== NULLPTR) {
         const type_id = this.z_$allocator!.views.u16[ptr >> 1]!;

         const registry = this.z_$get_registry();
         const entry = registry[type_id];

         const ExistingCtor = (
            typeof entry === 'function'
               ? (entry as Function)()
               : entry
         ) as IViewConstructor<T_Base>;

         const payload_offset = (2 + (ExistingCtor.z_$schema.alignment - 1)) & ~(ExistingCtor.z_$schema.alignment - 1);

         return new ExistingCtor(
            this.z_$allocator!.buffer,
            ptr + payload_offset,
            this.z_$allocator!
         );
      }

      /// #if IS_SAFETY_ENABLED
      if (!ctor_hint) {
         throw new Error(`cannot emplace into abstract fixed array at empty index ${index} without a constructor hint`);
      }
      /// #endif

      const registry = this.z_$get_registry();
      const type_id = typeof ctor_hint === 'number'
         ? ctor_hint
         : registry.findIndex(
            (e) => (
               typeof e === 'function'
                  ? (e as Function)()
                  : e
            ) === ctor_hint
         );

      /// #if IS_SAFETY_ENABLED
      if (type_id === -1) {
         throw new Error(`constructor ${ctor_hint!.name} is not registered`);
      }
      /// #endif

      const payload_schema = ctor_hint!.z_$schema;
      const payload_offset = (2 + (payload_schema.alignment - 1)) & ~(payload_schema.alignment - 1);
      const total_size = payload_offset + payload_schema.total_size;

      const new_ptr = this.z_$allocator!.allocate(total_size, this.constructor as IViewConstructor, this.z_$owner_allocation_ptr);
      this.z_$allocator!.views.u16[new_ptr >> 1] = type_id;
      this.z_$scratch_ptr_view.value = new_ptr;

      const view = new ctor_hint!(
         this.z_$allocator!.buffer,
         new_ptr + payload_offset,
         this.z_$allocator!
      );

      this.z_$view_cache[index!] = view;

      return view;
   }

   override z_$copy_from(source: this | Iterable<T_Base>): void {
      if (source == null) {
         return;
      }

      for (let i = 0; i < this.length; i++) {
         this.z_$scratch_ptr_view.z_$byte_offset = this.z_$byte_offset + (i * 4);
         const ptr = this.z_$scratch_ptr_view.value;

         if (ptr !== NULLPTR) {
            this.get(i)?.free?.();

            this.z_$allocator!.free(ptr);
            this.z_$scratch_ptr_view.value = NULLPTR;
         }
      }

      let i = 0;

      // TODO: for i loop
      for (const val of source) {
         if (i >= this.length) {
            break;
         }

         this.set(i, val);

         i++;
      }
   }

   override z_$hash(): number {
      let hash = 17;

      // TODO: for i loop
      for (const item of this) {
         hash = (Math.imul(31, hash) + ((item as unknown as IHashable).z_$hash?.() ?? 0)) | 0;
      }

      return hash;
   }

   override z_$equals(other: this | ArrayLike<T_Base>): boolean {
      if (
         other == null
         || typeof other.length !== 'number'
      ) {
         return false;
      }

      if (this.length !== other.length) {
         return false;
      }

      // @ts-expect-error
      const is_other_view = typeof other.get === 'function';

      for (let i = 0; i < this.length; i++) {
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

         if (!(a as unknown as IHashable).z_$equals?.(b as unknown as IHashable)) {
            return false;
         }
      }

      return true;
   }
}