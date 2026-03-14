'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/dynamic/dynamic-string.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { Pointer, IView, SchemaLayout, IViewConstructor, MetadataProperty, IAllocator } from '@eldritch-engine/type-utils/guerrero/index';
import type { IMemoryViews } from '@eldritch-engine/type-utils/guerrero/views';
import { Struct } from '@eldritch-engine/type-utils/guerrero/struct';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { NULLPTR, POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { GUERRERO_SCHEMA_PLACEHOLDER } from '@eldritch-engine/guerrero-core/runtime/placeholder';

export const text_encoder = new TextEncoder();
export const text_decoder = new TextDecoder();

@Reflectable()
export class DynamicString extends Struct {
   static override readonly z_$schema: SchemaLayout = GUERRERO_SCHEMA_PLACEHOLDER;

   static readonly z_$schema_props: MetadataProperty[] = [
      {
         property_key: 'value',
         order: 0,
         type: 'str',
         start_line: 0,
         start_column: 0,
         start_offset: 0,
         end_line: 0,
         end_column: 0,
         end_offset: 0,
         encoding: 'utf8'
      }
   ];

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
      /// #if IS_SAFETY_ENABLED
      if ((byte_offset % POINTER_SIZE) !== 0) {
         throw new Error(`${DynamicString.name} byte_offset ${byte_offset} is not aligned to ${POINTER_SIZE}`);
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

   get value(): string {
      const data_ptr = this.z_$control_block_ptr;

      if (data_ptr === NULLPTR) {
         return '';
      }

      /// #if IS_SAFETY_ENABLED
      if (data_ptr < 64) {
         throw new Error(`invalid string pointer ${data_ptr} at view offset ${this.z_$byte_offset}`);
      }
      /// #endif

      const length = this.z_$h_views.u32[data_ptr >> 2]!;

      if (length === 0) {
         return '';
      }

      /// #if IS_SAFETY_ENABLED
      if (data_ptr + 4 + length > this.z_$allocator!.buffer.byteLength) {
         throw new Error(`string length ${length} at ptr ${data_ptr} exceeds buffer size`);
      }
      /// #endif

      const string_bytes = this.z_$h_views.u8.subarray(data_ptr + 4, data_ptr + 4 + length);

      return text_decoder.decode(string_bytes);
   }

   set value(str: string) {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      const current_data_ptr = this.z_$control_block_ptr;

      logger.trace(`set value (str.length=${str.length}) on view @${this.z_$byte_offset}. current_ptr=${current_data_ptr}`);

      if (str === '') {
         if (current_data_ptr !== NULLPTR) {
            this.z_$allocator!.free(current_data_ptr);
            this.z_$control_block_ptr = NULLPTR;
         }

         return;
      }

      const encoded = text_encoder.encode(str);
      const encoded_len = encoded.length;
      const required_initial_capacity = 4 + encoded_len;

      let working_ptr: Pointer;

      if (current_data_ptr === NULLPTR) {
         working_ptr = this.z_$allocator!.allocate(
            required_initial_capacity,
            this.constructor as IViewConstructor,
            //
            this.z_$owner_allocation_ptr
         );
      } else {
         working_ptr = this.z_$allocator!.reallocate(
            current_data_ptr,
            required_initial_capacity,
            //
            this.constructor as IViewConstructor,
            this.z_$owner_allocation_ptr
         );
      }

      if (working_ptr === NULLPTR) {
         logger.critical(`failed to allocate ${required_initial_capacity} bytes for string`);

         return;
      }

      this.z_$control_block_ptr = working_ptr;

      this.z_$h_views.u32[working_ptr >> 2] = encoded_len;
      this.z_$h_views.u8.set(encoded, working_ptr + 4);
   }

   override z_$copy_from(source: this): void {
      if (source == null) {
         return;
      }

      this.value = source.value;
   }

   override free(): void {
      const current_data_ptr = this.z_$control_block_ptr;

      if (current_data_ptr !== NULLPTR) {
         this.z_$allocator!.free(current_data_ptr);
         this.z_$control_block_ptr = NULLPTR;
      }
   }
}