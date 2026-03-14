'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/fixed/array/fixed-array.ts
 */

import type { Pointer, IView, SchemaLayout, IViewConstructor, IAllocator } from '@eldritch-engine/type-utils/guerrero/index';
import type { IGuerreroFixedArray } from '@eldritch-engine/type-utils/guerrero/interfaces';
import { Struct } from '@eldritch-engine/type-utils/guerrero/struct';

// @ts-expect-error
export abstract class FixedArray<T_Internal extends IView, T_Public, L extends number> extends Struct implements IGuerreroFixedArray<T_Public, L> {
   static override z_$schema: SchemaLayout;

   readonly z_$value_constructor: IViewConstructor<T_Internal>;
   readonly z_$value_schema: SchemaLayout;
   readonly z_$length: L;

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
      value_constructor: IViewConstructor<T_Internal>,
      length: L
   ) {
      /// #if IS_SAFETY_ENABLED
      if (
         !value_constructor
         || !value_constructor.z_$schema
      ) {
         throw new Error(`element type '${value_constructor?.name ?? 'unknown'}' is missing a static z_$schema property`);
      }
      /// #endif

      super(
         buffer,
         byte_offset,
         allocator,
         //
         owner_constructor,
         owner_allocation_ptr,
         //
         is_new_instance
      );

      this.z_$value_constructor = value_constructor;
      this.z_$value_schema = value_constructor.z_$schema;
      this.z_$length = length;
   }

   [n: number]: T_Public | undefined;

   abstract get(index: number): T_Public | undefined;
   abstract set(index: number, value: T_Public): boolean;
   abstract emplace(index?: number, ctor_hint?: any): T_Public;

   indexOf(search_element: T_Public, from_index?: number): number {
      const start = Math.max(from_index ?? 0, 0);

      for (let i = start; i < this.length; i++) {
         if (this.get(i) === search_element) {
            return i;
         }
      }

      return -1;
   }

   push(..._values: T_Public[]): number {
      throw new Error('fixed arrays length is immutable, cannot push');
   }

   pop(): T_Public | undefined {
      throw new Error('fixed arrays length is immutable, cannot pop');
   }

   splice(_start: number, _delete_count?: number, ..._items: T_Public[]): T_Public[] {
      throw new Error('method not implemented: fixed arrays cannot be spliced (length is immutable)');
   }

   has(index: number): boolean {
      return index >= 0 && index < this.length;
   }

   delete(_index: number): boolean {
      return false;
   }

   includes(search_element: T_Public, from_index?: number): boolean {
      return this.indexOf(search_element, from_index) > -1;
   }

   clear(): void {
      throw new Error('fixed arrays length is immutable, cannot clear');
   }

   abstract override z_$copy_from(source: this | Iterable<T_Public>): void;

   each(callback: (value: T_Public, index: number) => void): void {
      for (let i = 0; i < this.length; i++) {
         const val = this.get(i);

         if (val != null) {
            callback(val, i);
         }
      }
   }

   *[Symbol.iterator](): IterableIterator<T_Public> {
      for (let i = 0; i < this.length; i++) {
         const val = this.get(i);

         if (val != null) {
            yield val;
         }
      }
   }

   *entries(): IterableIterator<[number, T_Public]> {
      for (let i = 0; i < this.length; i++) {
         const val = this.get(i);

         if (val != null) {
            yield [i, val];
         }
      }
   }

   *keys(): IterableIterator<number> {
      for (let i = 0; i < this.length; i++) {
         yield i;
      }
   }

   *values(): IterableIterator<T_Public> {
      yield* this[Symbol.iterator]();
   }

   get length(): L {
      return this.z_$length;
   }

   set length(_value: number) {
      throw new Error('fixed arrays are immutable, cannot change length');
   }

   /** @internal */
   z_$get_element_view(index: number): T_Internal | undefined {
      if (
         index < 0
         || index >= this.length
      ) {
         return;
      }

      const element_offset = this.z_$byte_offset + (index * this.z_$value_schema.total_size);

      return new this.z_$value_constructor(
         this.z_$buffer,
         element_offset,
         this.z_$allocator,
         //
         this.constructor as IViewConstructor,
         this.z_$byte_offset,
         //
         false
      );
   }

   override free(): void {
      if (this.z_$value_schema.has_dynamic_data) {
         for (let i = 0; i < this.length; i++) {
            const element_view = this.z_$get_element_view(i);

            element_view?.free?.();
         }
      }
   }

   abstract z_$hash(): number;
   abstract z_$equals(other: this): boolean;
}