'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/skeletons/dynamic-string-ascii.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import type { IAllocator, Pointer } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { NULLPTR, POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { DynamicStringAscii } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/dynamic-string-ascii';

export function make_test() {
   describe('runtime skeletons - DynamicStringAscii', () => {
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

      function create_string_view(offset: Pointer): DynamicStringAscii {
         if (offset + DynamicStringAscii.z_$schema.total_size > view_container_buffer.byteLength) {
            throw new Error('view container buffer too small for DynamicStringAscii at given offset');
         }

         return new DynamicStringAscii(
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

      it('should initialize with an empty string', () => {
         const view = create_string_view(0);
         expect(view.value).to_be('', 'initial value should be empty');
         expect(view.z_$control_block_ptr).to_be(NULLPTR, 'pointer should be null');
      });

      it('should store and retrieve standard ascii text', () => {
         const view = create_string_view(0);
         const text = 'Hello, World!';
         view.value = text;

         expect(view.value).to_be(text, 'retrieved value match');
         expect(view.z_$control_block_ptr).not.to_be(NULLPTR, 'pointer should be allocated');
      });

      it('should truncate non-ascii characters to their lower 8 bits', () => {
         const view = create_string_view(0);

         const mixed = 'Añ€';
         view.value = mixed;

         const retrieved = view.value;

         expect(retrieved.length).to_be(3, 'length match');
         expect(retrieved.charCodeAt(0)).to_be(65);
         expect(retrieved.charCodeAt(1)).to_be(241);
         expect(retrieved.charCodeAt(2)).to_be(172);

         expect(retrieved).to_be('Añ¬', 'truncation check');
      });

      it('should handle reallocation when string grows', () => {
         const view = create_string_view(0);
         view.value = 'short';
         const ptr1 = view.z_$control_block_ptr;

         view.value = 'a much longer string that definitely requires more space in the allocator';
         const ptr2 = view.z_$control_block_ptr;

         expect(view.value).to_be('a much longer string that definitely requires more space in the allocator', 'value integrity after grow');
         expect(ptr2).not.to_be(NULLPTR);
      });

      it('free() should release memory', () => {
         const view = create_string_view(0);
         view.value = 'to free';
         const ptr = view.z_$control_block_ptr;

         view.free();

         expect(view.z_$control_block_ptr).to_be(NULLPTR, 'pointer cleared');
         expect(view.value).to_be('', 'value cleared');

         /// #if IS_SAFETY_ENABLED
         expect(allocator.is_valid_memory_range(ptr, 1)).to_be(false, 'memory range invalidated');
         /// #endif
      });

      it('z_$copy_from should copy value', () => {
         const view1 = create_string_view(0);
         const view2 = create_string_view(POINTER_SIZE);

         view1.value = 'original';
         view2.z_$copy_from(view1);

         expect(view2.value).to_be('original', 'copy value');
         expect(view2.z_$control_block_ptr).not.to_be(view1.z_$control_block_ptr, 'deep copy pointer check');
      });
   });
}