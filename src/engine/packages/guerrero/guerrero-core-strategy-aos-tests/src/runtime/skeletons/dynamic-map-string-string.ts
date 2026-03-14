'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/skeletons/dynamic-map-string-string.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';

import { DynamicMapStringString } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/map/dynamic-map-string-string';
import { POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

export function make_test() {
   describe('runtime skeletons - DynamicMapStringString', () => {
      const ALLOCATOR_POOL_SIZE = 1024 * 64;
      const VIEW_CONTAINER_BUFFER_SIZE = 256;

      let allocator: IAllocator;
      let view_container_buffer: ArrayBuffer;
      let dyn_map: DynamicMapStringString;

      before_each(() => {
         const allocator_pool_buffer = new ArrayBuffer(ALLOCATOR_POOL_SIZE);

         allocator = new TlsfAllocator(allocator_pool_buffer, 0, ALLOCATOR_POOL_SIZE);
         view_container_buffer = new ArrayBuffer(VIEW_CONTAINER_BUFFER_SIZE);

         dyn_map = new DynamicMapStringString(
            view_container_buffer,
            0,
            allocator,
            //
            undefined,
            undefined,
            //
            false
         );
      });

      it('should initialize with size 0', () => {
         expect(dyn_map.size).to_be(0, 'initially created str-str map should be empty');
      });

      it('should set and get string values', () => {
         dyn_map.set('key1', 'value1');
         expect(dyn_map.size).to_be(1, 'map size should be 1 after setting string key/value pair');
         expect(dyn_map.get('key1')).to_be('value1', 'retrieved string value should match assigned string');
      });

      it('should update an existing string value', () => {
         dyn_map.set('key1', 'first');
         dyn_map.set('key1', 'second');
         expect(dyn_map.size).to_be(1, 'map size should remain 1 after updating value for existing string key');
         expect(dyn_map.get('key1')).to_be('second', 'string value should be updated correctly');
      });

      it('should return undefined for a non-existent key', () => {
         expect(dyn_map.get('nonexistent')).to_be_undefined('lookup of missing string key should return undefined');
      });

      it('should delete a key-value pair', () => {
         dyn_map.set('key1', 'value1');
         expect(dyn_map.has('key1')).to_be(true, 'sanity check: string key exists before deletion');

         const was_deleted = dyn_map.delete('key1');
         expect(was_deleted).to_be(true, 'delete should return true for existing string key');
         expect(dyn_map.has('key1')).to_be(false, 'string key should be removed after delete');
         expect(dyn_map.size).to_be(0, 'map size should be 0 after entry deletion');
      });

      it('should iterate over entries, keys, and values with native strings', () => {
         dyn_map.set('a', 'alpha');
         dyn_map.set('b', 'beta');
         dyn_map.set('c', 'gamma');

         const entries = [...dyn_map.entries()];
         expect(entries).to_contain_equal(['a', 'alpha'], 'iterator should contain correct string-string tuple for key "a"');
         expect(entries).to_contain_equal(['b', 'beta'], 'iterator should contain correct string-string tuple for key "b"');
         expect(entries).to_contain_equal(['c', 'gamma'], 'iterator should contain correct string-string tuple for key "c"');
         expect(entries.length).to_be(3, 'iterator should yield all 3 string pairs');

         const keys = [...dyn_map.keys()];
         expect(keys).to_contain('a', 'keys() iterator should contain "a"');
         expect(keys).to_contain('b', 'keys() iterator should contain "b"');
         expect(keys).to_contain('c', 'keys() iterator should contain "c"');
         expect(keys.length).to_be(3, 'keys() iterator should have 3 items');

         const values = [...dyn_map.values()];
         expect(values).to_contain('alpha', 'values() iterator should contain "alpha"');
         expect(values).to_contain('beta', 'values() iterator should contain "beta"');
         expect(values).to_contain('gamma', 'values() iterator should contain "gamma"');
         expect(values.length).to_be(3, 'values() iterator should have 3 items');

         const spread_entries = [...dyn_map];
         expect(spread_entries).to_equal(entries, 'Symbol.iterator should match result of entries()');
      });

      it('should clear all entries', () => {
         dyn_map.set('a', '1');
         dyn_map.set('b', '2');
         dyn_map.clear();

         expect(dyn_map.size).to_be(0, 'map should have size 0 after clear()');
         expect(dyn_map.has('a')).to_be(false, 'entries should be removed after clear()');
      });

      it('should copy from a native Map<string, string>', () => {
         const native_map = new Map([['x', 'xylophone'], ['y', 'yacht']]);
         dyn_map.z_$copy_from(native_map);

         expect(dyn_map.size).to_be(2, 'map should have size 2 after copying from native map');
         expect(dyn_map.get('x')).to_be('xylophone', 'copied value for "x" should match native map');
         expect(dyn_map.get('y')).to_be('yacht', 'copied value for "y" should match native map');
      });

      it('should handle emplace correctly', () => {
         const view = dyn_map.emplace('new_key');
         expect(view).to_be_defined('emplaced string view instance for string key should exist');
         expect(dyn_map.has('new_key')).to_be(true, 'string key should exist in map after emplace');
         expect(dyn_map.get('new_key')).to_be('', 'initial emplaced dynamic string should be empty');

         view.value = 'emplaced_value';
         expect(dyn_map.get('new_key')).to_be('emplaced_value', 'lookup should reflect update made to the emplaced string view');
      });

      describe('low-level pointer manipulation', () => {
         it('should allow swapping the data of two maps by swapping their control pointers', () => {
            const map1 = new DynamicMapStringString(
               view_container_buffer,
               0,
               allocator,
               //
               undefined,
               undefined,
               //
               false
            );

            const map2 = new DynamicMapStringString(
               view_container_buffer,
               POINTER_SIZE,
               allocator,
               //
               undefined,
               undefined,
               //
               false
            );

            map1.set('a', '1');
            map1.set('b', '2');
            map2.set('x', '100');

            expect(map1.size).to_be(2, 'sanity check: map 1 size 2');
            expect(map2.size).to_be(1, 'sanity check: map 2 size 1');
            expect(map1.get('a')).to_be('1', 'map 1 key a integrity');
            expect(map2.get('x')).to_be('100', 'map 2 key x integrity');

            const ptr1 = map1.z_$control_block_ptr;
            const ptr2 = map2.z_$control_block_ptr;

            map1.z_$control_block_ptr = ptr2;
            map2.z_$control_block_ptr = ptr1;

            expect(map1.size).to_be(1, 'map 1 size should reflect swapped pointer');
            expect(map2.size).to_be(2, 'map 2 size should reflect swapped pointer');
            expect(map1.get('x')).to_be('100', 'map 1 should now return data from map 2 pointer');
            expect(map2.get('a')).to_be('1', 'map 2 should now return data from map 1 pointer');
            expect(map1.has('a')).to_be(false, 'map 1 should no longer possess original key a');
            expect(map2.has('x')).to_be(false, 'map 2 should no longer possess original key x');

            map1.free();
            map2.free();
         });
      });

      describe('deep equality and hashing', () => {
         let other_map: DynamicMapStringString;

         before_each(() => {
            const other_buf = new ArrayBuffer(256);

            other_map = new DynamicMapStringString(
               other_buf,
               0,
               allocator,
               //
               undefined,
               undefined,
               //
               false
            );
         });

         it('should be equal if contents are identical', () => {
            dyn_map.set('a', '1');
            dyn_map.set('b', '2');

            other_map.set('a', '1');
            other_map.set('b', '2');

            expect(dyn_map.z_$equals(other_map)).to_be(true, 'identical str-str maps should be equal');
            expect(dyn_map.z_$hash()).to_be(other_map.z_$hash(), 'hashes for identical str-str maps should match');
         });

         it('hashing should be order independent', () => {
            dyn_map.set('a', '1');
            dyn_map.set('b', '2');

            other_map.set('b', '2');
            other_map.set('a', '1');

            expect(dyn_map.z_$equals(other_map)).to_be(true, 'str-str map equality should be order-independent');
            expect(dyn_map.z_$hash()).to_be(other_map.z_$hash(), 'str-str map hashing should be order-independent');
         });

         it('should not be equal if size differs', () => {
            dyn_map.set('a', '1');
            other_map.set('a', '1');
            other_map.set('b', '2');

            expect(dyn_map.z_$equals(other_map)).to_be(false, 'maps with different string entry counts should not be equal');
         });

         it('should not be equal if values differ', () => {
            dyn_map.set('a', '1');
            other_map.set('a', '2');

            expect(dyn_map.z_$equals(other_map)).to_be(false, 'maps with different strings for the same key should not be equal');
         });
      });
   });
}