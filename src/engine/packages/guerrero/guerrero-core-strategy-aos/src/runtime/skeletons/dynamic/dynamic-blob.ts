'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/dynamic/dynamic-blob.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { Pointer, IView, SchemaLayout, IViewConstructor, IAllocator } from '@eldritch-engine/type-utils/guerrero/index';
import type { IMemoryViews } from '@eldritch-engine/type-utils/guerrero/views';
import type { IGuerreroBlob } from '@eldritch-engine/type-utils/guerrero/markers';

import { Struct } from '@eldritch-engine/type-utils/guerrero/struct';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { NULLPTR, POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';
import { align_up } from '@eldritch-engine/guerrero-core/runtime/allocator/block_utils';

import { GUERRERO_SCHEMA_PLACEHOLDER } from '@eldritch-engine/guerrero-core/runtime/placeholder';

export type TypedArray =
   | Uint8Array
   | Uint16Array
   | Uint32Array
   | BigUint64Array
   | Int8Array
   | Int16Array
   | Int32Array
   | BigInt64Array
   | Float32Array
   | Float64Array;

export type TypedArrayConstructor = {
   BYTES_PER_ELEMENT: number;
   //
   new(
      buffer: ArrayBufferLike,
      byte_offset?: number,
      length?: number
   ): TypedArray;
};

@Reflectable()
export class DynamicBlob<T extends TypedArray = Uint8Array> extends Struct implements IGuerreroBlob<any> {
   static override readonly z_$schema: SchemaLayout = GUERRERO_SCHEMA_PLACEHOLDER;

   [n: number]: any;

   readonly z_$array_ctor: {
      BYTES_PER_ELEMENT: number;
      //
      new(
         buffer: ArrayBufferLike,
         byte_offset?: number,
         length?: number
      ): TypedArray;
   };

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
      array_ctor: TypedArrayConstructor
   ) {
      /// #if IS_SAFETY_ENABLED
      if ((byte_offset % POINTER_SIZE) !== 0) {
         throw new Error(`blob byte_offset ${byte_offset} is not aligned to ${POINTER_SIZE}`);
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

      this.z_$array_ctor = array_ctor;
   }

   get z_$h_views(): IMemoryViews {
      return this.z_$allocator!.views;
   }

   get z_$control_block_ptr(): Pointer {
      return this.z_$views.u32[this.z_$byte_offset >> 2]!;
   }

   set z_$control_block_ptr(value: Pointer) {
      this.z_$views.u32[this.z_$byte_offset >> 2] = value;
   }

   get z_$data_start_offset(): number {
      return align_up(4, this.z_$array_ctor.BYTES_PER_ELEMENT);
   }

   get length(): number {
      const data_ptr = this.z_$control_block_ptr;

      if (data_ptr === NULLPTR) {
         return 0;
      }

      const byte_length = this.z_$h_views.u32[data_ptr >> 2]!;

      return byte_length / this.z_$array_ctor.BYTES_PER_ELEMENT;
   }

   set length(new_len: number) {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      const current_ptr = this.z_$control_block_ptr;
      const stride = this.z_$array_ctor.BYTES_PER_ELEMENT;
      const new_byte_length = new_len * stride;
      const data_start = this.z_$data_start_offset;

      const required_payload = new_byte_length > 0
         ? data_start + new_byte_length
         : 0;

      logger.trace(`resize blob to length ${new_len} (${new_byte_length} bytes)`);

      let new_ptr: Pointer;

      if (current_ptr === NULLPTR) {
         new_ptr = required_payload > 0
            ? this.z_$allocator!.allocate(required_payload, this.constructor as IViewConstructor, this.z_$owner_allocation_ptr)
            : NULLPTR;
      } else {
         if (required_payload > 0) {
            new_ptr = this.z_$allocator!.reallocate(current_ptr, required_payload, this.constructor as IViewConstructor, this.z_$owner_allocation_ptr);
         } else {
            this.z_$allocator!.free(current_ptr);

            new_ptr = NULLPTR;
         }
      }

      this.z_$control_block_ptr = new_ptr;

      if (new_ptr !== NULLPTR) {
         this.z_$h_views.u32[new_ptr >> 2] = new_byte_length;
      }
   }

   get bytes(): T {
      const data_ptr = this.z_$control_block_ptr;

      if (data_ptr === NULLPTR) {
         return new this.z_$array_ctor(new ArrayBuffer(0)) as T;
      }

      const byte_length = this.z_$h_views.u32[data_ptr >> 2]!;
      const element_count = byte_length / this.z_$array_ctor.BYTES_PER_ELEMENT;

      return new this.z_$array_ctor(this.z_$allocator!.buffer, data_ptr + this.z_$data_start_offset, element_count) as T;
   }

   set bytes(data: ArrayBufferLike | ArrayLike<number> | T) {
      let source: TypedArray;

      if (data instanceof this.z_$array_ctor) {
         source = data;
      } else {
         // @ts-expect-error
         source = new this.z_$array_ctor(data);
      }

      const element_count = source.length;
      this.length = element_count;

      if (element_count > 0) {
         // @ts-expect-error
         this.bytes.set(source);
      }
   }

   get(index: number): any {
      /// #if IS_SAFETY_ENABLED
      if (
         index < 0
         || index >= this.bytes.length
      ) {
         throw new RangeError(`blob index out of bounds: ${index} (length: ${this.bytes.length})`);
      }
      /// #endif

      return this.bytes[index];
   }

   // TODO: no branching
   set(index: number, value: any): void;
   set(array: ArrayLike<number> | ArrayBufferLike | T, offset?: number): void;
   set(arg: any, offset?: number): void {
      if (
         typeof arg === 'number'
         || typeof arg === 'bigint'
         || (
            typeof arg === 'string'
            && !Number.isNaN(Number(arg))
         )
      ) {
         /// #if IS_SAFETY_ENABLED
         if (
            Number(arg) < 0
            || Number(arg) >= this.bytes.length
         ) {
            throw new RangeError(`blob index out of bounds: ${arg}`);
         }
         /// #endif

         this.bytes[Number(arg)] = offset!;

         return;
      }

      let source: TypedArray;

      if (arg instanceof this.z_$array_ctor) {
         source = arg;
      } else {
         source = new this.z_$array_ctor(arg);
      }

      if (
         offset == null
         && source.length !== this.length
      ) {
         this.length = source.length;
      }

      // @ts-expect-error
      this.bytes.set(source, offset);
   }

   clear(): void {
      if (this.z_$control_block_ptr !== NULLPTR) {
         // @ts-expect-error
         this.bytes.fill(0);
      }
   }

   fill(value: any, start?: number, end?: number): this {
      if (this.z_$control_block_ptr !== NULLPTR) {
         // @ts-expect-error
         this.bytes.fill(value, start, end);
      }

      return this;
   }

   subarray(begin?: number, end?: number): T {
      return this.bytes.subarray(begin, end) as T;
   }

   *[Symbol.iterator](): IterableIterator<any> {
      const b = this.bytes;

      for (let i = 0; i < b.length; i++) {
         yield b[i];
      }
   }

   override z_$copy_from(source: this | T | ArrayLike<number> | ArrayBufferLike): void {
      if (source == null) {
         this.length = 0;

         return;
      }

      if (source instanceof DynamicBlob) {
         this.bytes = source.bytes;
      } else {
         this.bytes = source;
      }
   }

   override free(): void {
      const current_data_ptr = this.z_$control_block_ptr;

      if (current_data_ptr !== NULLPTR) {
         this.z_$allocator!.free(current_data_ptr);
         this.z_$control_block_ptr = NULLPTR;
      }
   }
}