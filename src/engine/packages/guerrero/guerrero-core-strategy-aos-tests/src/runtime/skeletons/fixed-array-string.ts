'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/skeletons/fixed-array-string.ts
 */

import { describe, it, expect, before_each, spy_on } from '@eldritch-engine/test/index';

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { NULLPTR } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { DynamicString } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/dynamic-string';
import { FixedArrayString } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/fixed/array/fixed-array-string';

export function make_test() {
   describe('runtime skeletons - FixedArrayString', () => {
      let allocator: IAllocator;
      let test_view_buffer: ArrayBuffer;
      let string_array: FixedArrayString<2>;

      before_each(() => {
         const allocator_pool_buffer = new ArrayBuffer(1024 * 16);
         allocator = new TlsfAllocator(allocator_pool_buffer);
         test_view_buffer = new ArrayBuffer(256);

         string_array = new FixedArrayString(
            test_view_buffer,
            0,
            allocator,
            //
            undefined,
            undefined,
            //
            false,
            //
            2
         );
      });

      it('should initialize with correct length', () => {
         expect(string_array.length).to_be(2, 'fixed string array should have length 2');
      });

      it('should allow getting and setting string elements', () => {
         string_array.set(0, 'hello');
         string_array.set(1, 'world');

         expect(string_array.get(0)).to_be('hello', 'index 0 string match');
         expect(string_array.get(1)).to_be('world', 'index 1 string match');
      });

      describe('indexOf and includes', () => {
         before_each(() => {
            string_array.set(0, 'alpha');
            string_array.set(1, 'beta');
         });

         it('should find index of a string', () => {
            expect(string_array.indexOf('beta')).to_be(1, 'should find index of existing string');
         });

         it('should return -1 for non-existent string', () => {
            expect(string_array.indexOf('gamma')).to_be(-1, 'should return -1 for missing string');
         });

         it('should return true from includes()', () => {
            expect(string_array.includes('alpha')).to_be(true, 'includes() should return true for present string');
         });
      });


      it('setting a string should allocate memory for it', () => {
         string_array.set(0, 'test1');
         const dynamic_string_view_element = string_array.z_$get_element_view(0)!;

         expect(dynamic_string_view_element).to_be_instance_of(DynamicString, 'internal element view should be a DynamicString');
         expect(dynamic_string_view_element.z_$control_block_ptr).not.to_be(NULLPTR, 'heap memory should be allocated for the string data');
      });

      it('free() should call free on its DynamicString elements', () => {
         string_array.set(0, 'alpha');
         string_array.set(1, 'beta');

         expect(string_array.get(0)).to_be('alpha', 'sanity check: index 0 set');
         expect(string_array.get(1)).to_be('beta', 'sanity check: index 1 set');

         const free_spy_on_prototype = spy_on(DynamicString.prototype, 'free');
         string_array.free();
         expect(free_spy_on_prototype).to_have_been_called_times(2, 'exactly 2 recursive free calls expected for 2 string elements');
         free_spy_on_prototype.mock_restore();
      });

      describe('deep equality and hashing', () => {
         let other_array: FixedArrayString<2>;

         before_each(() => {
            const other_buf = new ArrayBuffer(256);

            other_array = new FixedArrayString(
               other_buf,
               0,
               allocator,
               //
               undefined,
               undefined,
               //
               false,
               //
               2
            );
         });

         it('should be equal if contents match', () => {
            string_array.set(0, 'foo');
            string_array.set(1, 'bar');

            other_array.set(0, 'foo');
            other_array.set(1, 'bar');

            expect(string_array.z_$equals(other_array)).to_be(true, 'fixed string arrays with identical strings in order should be equal');
            expect(string_array.z_$hash()).to_be(other_array.z_$hash(), 'hashes for identical fixed string arrays should match');
         });

         it('should not be equal if order differs', () => {
            string_array.set(0, 'foo');
            string_array.set(1, 'bar');

            other_array.set(0, 'bar');
            other_array.set(1, 'foo');

            expect(string_array.z_$equals(other_array)).to_be(false, 'string order mismatch in fixed array should cause inequality');
            expect(string_array.z_$hash()).not.to_be(other_array.z_$hash(), 'hashes should differ when string order differs');
         });
      });
   });
}