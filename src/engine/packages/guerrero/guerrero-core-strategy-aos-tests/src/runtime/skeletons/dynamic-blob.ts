'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/skeletons/dynamic-blob.ts
 */

import { describe, it, expect, before_each, spy_on } from '@eldritch-engine/test/index';

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { NULLPTR, POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { DynamicBlob, type TypedArrayConstructor, type TypedArray } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/dynamic-blob';

export function make_test() {
   describe('runtime skeletons - DynamicBlob', () => {
      const ALLOCATOR_POOL_SIZE = 1024 * 16;
      const VIEW_CONTAINER_BUFFER_SIZE = 256;

      let allocator: IAllocator;
      let view_container_buffer: ArrayBuffer;

      before_each(() => {
         const allocator_pool_buffer = new ArrayBuffer(ALLOCATOR_POOL_SIZE);

         allocator = new TlsfAllocator(allocator_pool_buffer, 0, ALLOCATOR_POOL_SIZE);
         view_container_buffer = new ArrayBuffer(VIEW_CONTAINER_BUFFER_SIZE);
      });

      function create_blob_view<T extends TypedArray>(
         offset: number,
         ctor: TypedArrayConstructor = Uint8Array
      ): DynamicBlob<T> {
         return new DynamicBlob<T>(
            view_container_buffer,
            offset,
            allocator,
            //
            undefined,
            undefined,
            //
            false,
            //
            ctor
         );
      }

      it('should initialize empty with null pointer for various types', () => {
         const blob_u8 = create_blob_view<Uint8Array>(0, Uint8Array);
         const blob_u32 = create_blob_view<Uint32Array>(POINTER_SIZE, Uint32Array);

         expect(blob_u8.z_$control_block_ptr).to_be(NULLPTR);
         expect(blob_u8.bytes.length).to_be(0);
         expect(blob_u8.bytes).to_be_instance_of(Uint8Array);

         expect(blob_u32.z_$control_block_ptr).to_be(NULLPTR);
         expect(blob_u32.bytes.length).to_be(0);
         expect(blob_u32.bytes).to_be_instance_of(Uint32Array);
      });

      it('should store and retrieve a Uint32Array', () => {
         const blob = create_blob_view<Uint32Array>(0, Uint32Array);
         const data = new Uint32Array([0xDEADBEEF, 0xCAFEBABE, 1337]);

         blob.bytes = data;

         expect(blob.z_$control_block_ptr).not.to_be(NULLPTR);
         const retrieved = blob.bytes;

         expect(retrieved).to_be_instance_of(Uint32Array);
         expect(retrieved.length).to_be(3, 'element count match');
         expect(retrieved.byteLength).to_be(12, 'byte length match');
         expect(retrieved[0]).to_be(0xDEADBEEF);
         expect(retrieved[2]).to_be(1337);

         const heap_view = new DataView(allocator.buffer);
         expect(heap_view.getUint32(blob.z_$control_block_ptr, true)).to_be(12, 'header should store total bytes');
      });

      it('should store and retrieve a Float32Array', () => {
         const blob = create_blob_view<Float32Array>(0, Float32Array);
         const data = new Float32Array([1.1, 2.2, 3.3]);

         blob.bytes = data;

         const retrieved = blob.bytes;
         expect(retrieved).to_be_instance_of(Float32Array);
         expect(retrieved[0]).to_be_close_to(1.1, 5);
         expect(retrieved[2]).to_be_close_to(3.3, 5);
      });

      it('should handle BigUint64Array', () => {
         const blob = create_blob_view<BigUint64Array>(0, BigUint64Array);
         const data = new BigUint64Array([1n, 0xFFFFFFFFFFFFFFFFn]);

         blob.bytes = data;

         const retrieved = blob.bytes;
         expect(retrieved).to_be_instance_of(BigUint64Array);
         expect(retrieved[0]).to_be(1n);
         expect(retrieved[1]).to_be(0xFFFFFFFFFFFFFFFFn);
         expect(retrieved.byteLength).to_be(16);
      });

      it('should handle resizing correctly for multi-byte arrays', () => {
         const blob = create_blob_view<Uint32Array>(0, Uint32Array);

         blob.bytes = new Uint32Array([1, 2]);
         const ptr1 = blob.z_$control_block_ptr;

         const obstacle = allocator.allocate(64);

         const large_data = new Uint32Array(100).fill(42);
         blob.bytes = large_data;

         expect(blob.z_$control_block_ptr).not.to_be(ptr1);
         expect(blob.bytes.length).to_be(100);
         expect(blob.bytes[99]).to_be(42);

         allocator.free(obstacle);
      });

      it('z_$copy_from should perform deep copy between compatible typed views', () => {
         const blob1 = create_blob_view<Uint16Array>(0, Uint16Array);
         const blob2 = create_blob_view<Uint16Array>(POINTER_SIZE, Uint16Array);

         blob1.bytes = new Uint16Array([10, 20, 30]);
         blob2.z_$copy_from(blob1);

         expect(blob2.bytes).to_be_instance_of(Uint16Array);
         expect(blob2.bytes).to_equal(new Uint16Array([10, 20, 30]));

         blob1.bytes = new Uint16Array([0, 0]);
         expect(blob2.bytes.length).to_be(3, 'independence check');
      });

      it('free() should release memory and nullify pointer', () => {
         const blob = create_blob_view<Float64Array>(0, Float64Array);
         blob.bytes = new Float64Array([1.23, 4.56]);

         const ptr = blob.z_$control_block_ptr;
         blob.free();

         expect(blob.z_$control_block_ptr).to_be(NULLPTR);
         expect(blob.bytes.length).to_be(0);

         /// #if IS_SAFETY_ENABLED
         expect(allocator.is_valid_memory_range(ptr, 1)).to_be(false);
         /// #endif
      });

      it(`should automatically free resources when using the 'using' keyword`, () => {
         const free_spy = spy_on(DynamicBlob.prototype, 'free');
         let ptr = NULLPTR;

         {
            using blob = create_blob_view<Uint8Array>(0, Uint8Array);

            blob.bytes = new Uint8Array([10, 20, 30]);
            ptr = blob.z_$control_block_ptr;

            expect(ptr).not.to_be(NULLPTR, 'blob should have allocated memory');
         }

         expect(free_spy).to_have_been_called();
         free_spy.mock_restore();

         /// #if IS_SAFETY_ENABLED
         expect(allocator.is_valid_memory_range(ptr, 1)).to_be(false, 'memory should be invalid after scope exit');
         /// #endif
      });
   });
}