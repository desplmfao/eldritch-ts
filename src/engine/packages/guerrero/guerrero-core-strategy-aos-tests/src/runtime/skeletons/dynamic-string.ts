'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/skeletons/dynamic-string.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import type { IAllocator, Pointer } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { NULLPTR, POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { DynamicString } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/dynamic-string';

const text_encoder = new TextEncoder();

export function make_test() {
   describe('runtime skeletons - DynamicString', () => {
      const ALLOCATOR_POOL_SIZE = 1024 * 16;
      const VIEW_CONTAINER_BUFFER_SIZE = 256;

      let allocator: IAllocator;
      let view_container_buffer: ArrayBuffer;

      before_each(() => {
         const allocator_pool_buffer = new ArrayBuffer(ALLOCATOR_POOL_SIZE);

         allocator = new TlsfAllocator(allocator_pool_buffer, 0, ALLOCATOR_POOL_SIZE);
         view_container_buffer = new ArrayBuffer(VIEW_CONTAINER_BUFFER_SIZE);
      });

      after_each(() => { });

      function create_string_view(offset: Pointer): DynamicString {
         if (offset + DynamicString.z_$schema.total_size > view_container_buffer.byteLength) {
            throw new Error('view container buffer too small for DynamicString at given offset');
         }

         return new DynamicString(
            view_container_buffer,
            offset,
            allocator,
            //
            undefined,
            undefined,
            //
            false
         );
      }

      it('should have correct static schema information', () => {
         /// #if RUNTIME_GUERRERO_DEBUG_SCHEMA
         // expect(DynamicString.z_$schema.class_ctor).to_be(DynamicString, 'schema constructor reference should point to DynamicString'); // ????
         /// #endif
         expect(DynamicString.z_$schema.total_size).to_be(POINTER_SIZE, 'schema total size should match system pointer size');
         expect(DynamicString.z_$schema.alignment).to_be(POINTER_SIZE, 'schema alignment should match system pointer alignment');
         expect(DynamicString.z_$schema.has_dynamic_data).to_be(true, 'has_dynamic_data flag should be true for strings');
         expect(DynamicString.z_$schema.properties.length).to_be(1, 'string schema should contain exactly one virtual property');
         /// #if RUNTIME_GUERRERO_DEBUG_SCHEMA
         expect(DynamicString.z_$schema.properties[0]!.property_key).to_be('value', 'virtual property key should be "value"');
         /// #endif
      });

      it('should initialize with an empty string and null data pointer', () => {
         const view_instance = create_string_view(0);
         expect(view_instance.value).to_be('', 'uninitialized string should return an empty string');
         expect(view_instance.z_$control_block_ptr).to_be(NULLPTR, 'initial control pointer should be null');
      });

      it('should set and get a simple string', () => {
         const view_instance = create_string_view(0);
         const test_string = 'Hello, World!';

         view_instance.value = test_string;
         expect(view_instance.value).to_be(test_string, 'retrieved string should match assigned string');

         const internal_data_ptr = view_instance.z_$control_block_ptr;
         expect(internal_data_ptr).not.to_be(NULLPTR, 'control pointer should be set after string assignment');
      });

      it('should set to an empty string, freeing previous data', () => {
         const view_instance = create_string_view(0);

         view_instance.value = 'not empty';
         const ptr_before_empty = view_instance.z_$control_block_ptr;
         expect(ptr_before_empty).not.to_be(NULLPTR, 'sanity check: pointer should be valid before clearing');

         view_instance.value = '';
         expect(view_instance.value).to_be('', 'retrieved value should be empty after clear');
         const ptr_after_empty = view_instance.z_$control_block_ptr;
         expect(ptr_after_empty).to_be(NULLPTR, 'control pointer should be nullified after setting empty string');

         const check_alloc = allocator.allocate(text_encoder.encode('not empty').length + 4);
         expect(check_alloc).not.to_be(NULLPTR, 'allocator must remain functional after string memory release');

         if (check_alloc !== NULLPTR) {
            allocator.free(check_alloc);
         }
      });

      it('should handle reallocating from a short string to a long string', () => {
         const view_instance = create_string_view(0);
         const short_string = 'short';
         const long_string = 'this is a much, much, much longer string that definitely requires reallocation';

         view_instance.value = short_string;
         expect(view_instance.value).to_be(short_string, 'sanity check: short string set');

         const temp_allocs: Pointer[] = [];

         for (let i = 0; i < 5; ++i) {
            const p = allocator.allocate(32);

            if (p !== NULLPTR) {
               temp_allocs.push(p);
            }
         }

         view_instance.value = long_string;
         const ptr2 = view_instance.z_$control_block_ptr;
         expect(view_instance.value).to_be(long_string, 'long string should be stored correctly after reallocation');
         expect(ptr2).not.to_be(NULLPTR, 'control pointer should still be valid after resize');

         for (const p of temp_allocs) {
            allocator.free(p);
         }
      });

      it('should handle reallocating from a long string to a short string', () => {
         const view_instance = create_string_view(0);
         const long_string = 'another very long string to start with for this test case';
         const short_string = 'tiny';

         view_instance.value = long_string;
         expect(view_instance.value).to_be(long_string, 'sanity check: initial long string set');

         view_instance.value = short_string;
         const ptr2 = view_instance.z_$control_block_ptr;
         expect(view_instance.value).to_be(short_string, 'shrunk string content integrity check');
         expect(ptr2).not.to_be(NULLPTR, 'pointer should remain valid after shrink (possible in-place reuse)');
      });

      it('multiple DynamicString instances should manage their data independently', () => {
         const view1 = create_string_view(0);
         const view2 = create_string_view(DynamicString.z_$schema.total_size);
         const str1 = 'string for view 1';
         const str2 = 'totally different string for view 2';

         view1.value = str1;
         view2.value = str2;

         expect(view1.value).to_be(str1, 'view 1 should store its own string');
         expect(view2.value).to_be(str2, 'view 2 should store its own string independently');

         view1.value = 'updated view 1';
         expect(view1.value).to_be('updated view 1', 'view 1 update check');
         expect(view2.value).to_be(str2, 'view 2 should not be affected by changes in view 1');

         view2.free();
         expect(view2.value).to_be('', 'view 2 should be cleared after free()');
         expect(view1.value).to_be('updated view 1', 'view 1 should not be affected by free() call on view 2');
      });

      it('free() should clear the string and free allocated memory', () => {
         const view_instance = create_string_view(0);

         view_instance.value = 'some data to be freed';
         const ptr_before_free = view_instance.z_$control_block_ptr;
         expect(ptr_before_free).not.to_be(NULLPTR, 'sanity check: pointer valid before free');

         view_instance.free();
         expect(view_instance.value).to_be('', 'value should return empty after free()');
         const ptr_after_free = view_instance.z_$control_block_ptr;
         expect(ptr_after_free).to_be(NULLPTR, 'pointer should be explicitly nullified after free()');
      });

      it('setting value multiple times with varying lengths', () => {
         const view_instance = create_string_view(0);
         const strings = [
            'a', 'ab', 'abc', 'abcd', 'abcde', 'abcdef', 'abcdefg',
            'abcdefgh'.repeat(5), 'tiny', '',
            'another long one that might cause a move in the allocator pool if fragmented',
            'back to short'
         ];

         for (const str of strings) {
            view_instance.value = str;
            expect(view_instance.value).to_be(str, `data integrity failure during multi-assignment sequence for string: "${str}"`);

            if (str === '') {
               expect(view_instance.z_$control_block_ptr).to_be(NULLPTR, 'empty string in sequence should nullify pointer');
            } else {
               expect(view_instance.z_$control_block_ptr).not.to_be(NULLPTR, 'non-empty string in sequence should maintain valid pointer');
            }
         }
      });

      it('should handle utf-8 characters correctly', () => {
         const view_instance = create_string_view(0);
         const utf8_string = 'こんにちは世界 sección';

         view_instance.value = utf8_string;
         expect(view_instance.value).to_be(utf8_string, 'multibyte utf-8 string reconstruction failed');

         const ptr = view_instance.z_$control_block_ptr;
         expect(ptr).not.to_be(NULLPTR, 'control pointer should be set for utf-8 string');

         const encoded_original = text_encoder.encode(utf8_string);
         const string_data_buffer = allocator.buffer;
         const string_data_view = new DataView(string_data_buffer);

         const stored_length = string_data_view.getUint32(ptr, true);
         expect(stored_length).to_be(encoded_original.byteLength, 'raw byte length in heap header should match encoded size');

         const stored_bytes = new Uint8Array(string_data_buffer, ptr + 4, stored_length);
         expect(stored_bytes).to_equal(encoded_original, 'raw heap bytes should match original encoded utf-8 data');
      });

      describe('low-level pointer manipulation', () => {
         it('should allow setting the control pointer to null', () => {
            const view = create_string_view(0);
            view.value = 'hello';
            expect(view.z_$control_block_ptr).not.to_be(NULLPTR, 'sanity check: pointer exists');

            view.z_$control_block_ptr = NULLPTR;
            expect(view.value).to_be('', 'manually setting pointer to null should result in empty string');
            expect(view.z_$control_block_ptr).to_be(NULLPTR, 'null pointer should be reflected in getter');
         });

         it('should allow setting the control pointer to a valid allocation', () => {
            const view = create_string_view(0);
            const str = 'manual';
            const encoded = text_encoder.encode(str);
            const size = 4 + encoded.length;

            const ptr = allocator.allocate(size);
            const string_data_view = new DataView(allocator.buffer);
            string_data_view.setUint32(ptr, encoded.length, true);
            new Uint8Array(allocator.buffer, ptr + 4, encoded.length).set(encoded);

            view.z_$control_block_ptr = ptr;
            expect(view.value).to_be(str, 'manually assigned pointer should correctly reconstruct the string');
            expect(view.z_$control_block_ptr).to_be(ptr, 'manual pointer should be stored exactly as provided');

            view.free();
         });
      });
   });
}