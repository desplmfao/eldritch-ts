'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/skeletons/dynamic-map-string-of.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IView, Pointer, SchemaLayout, IHashable, IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { NULLPTR, LITTLE_ENDIAN, POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { DynamicString } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/dynamic-string';
import { DynamicMapStringOf } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/map/dynamic-map-string-of';
import { hash_djb2 } from '@eldritch-engine/utils/hash';

export class MockStructView implements IView, IHashable {
   static readonly z_$schema: SchemaLayout = {
      class_name: MockStructView.name,
      total_size: 8,
      alignment: 4,
      has_dynamic_data: true,
      properties: [
         {
            property_key: 'id',
            order: 0,
            type: 'u32',
            start_line: 0,
            start_column: 0,
            start_offset: 0,
            end_line: 0,
            end_column: 0,
            end_offset: 0,
            offset: 0,
            size: 4,
            alignment: 4,
            binary_info: {
               size: 4,
               alignment: 4,
               is_nested_struct: false,
               is_dynamic: false,
               has_dynamic_data: false,
               is_optional: false,
               is_ptr: false
            }
         },
         {
            property_key: 'name',
            order: 1,
            type: 'string',
            start_line: 0,
            start_column: 0,
            start_offset: 0,
            end_line: 0,
            end_column: 0,
            end_offset: 0,
            offset: 4,
            size: 4,
            alignment: 4,
            binary_info: {
               size: 4,
               alignment: 4,
               is_nested_struct: false,
               is_dynamic: true,
               has_dynamic_data: true,
               is_optional: false,
               is_ptr: true
            }
         }
      ]
   };

   readonly z_$view: DataView;
   readonly z_$buffer: ArrayBufferLike;
   z_$byte_offset: Pointer;
   readonly z_$allocator: IAllocator;

   z_$name_view: DynamicString;

   constructor(
      buffer: ArrayBufferLike,
      byte_offset: Pointer,
      allocator: IAllocator
   ) {
      this.z_$buffer = buffer;
      this.z_$byte_offset = byte_offset;
      this.z_$allocator = allocator;
      this.z_$view = new DataView(buffer);

      this.z_$name_view = new DynamicString(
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

   get id(): number {
      return this.z_$view.getUint32(this.z_$byte_offset + 0, LITTLE_ENDIAN);
   }

   set id(value: number) {
      this.z_$view.setUint32(this.z_$byte_offset + 0, value, LITTLE_ENDIAN);
   }

   get name(): DynamicString {
      this.z_$name_view.z_$byte_offset = this.z_$byte_offset + 4;

      return this.z_$name_view;
   }

   z_$copy_from(source: MockStructView): void {
      this.id = source.id;
      this.name.value = source.name.value;
   }

   z_$hash(): number {
      return (this.id ^ hash_djb2(this.name.value)) | 0;
   }

   z_$equals(other: this): boolean {
      return this.id === other.id
         && this.name.value === other.name.value;
   }

   free(): void {
      this.name.free();
   }

   [Symbol.dispose](): void {
      this.free();
   }
}

export function make_test() {
   describe('runtime skeletons - DynamicMapStringOf', () => {
      const ALLOCATOR_POOL_SIZE = 1024 * 128;
      const VIEW_CONTAINER_BUFFER_SIZE = 256;

      let allocator: IAllocator;
      let view_container_buffer: ArrayBuffer;
      let dyn_map: DynamicMapStringOf<MockStructView>;

      before_each(() => {
         const allocator_pool_buffer = new ArrayBuffer(ALLOCATOR_POOL_SIZE);
         allocator = new TlsfAllocator(allocator_pool_buffer, 0, ALLOCATOR_POOL_SIZE);
         view_container_buffer = new ArrayBuffer(VIEW_CONTAINER_BUFFER_SIZE);

         dyn_map = new DynamicMapStringOf(
            view_container_buffer,
            0,
            allocator,
            //
            undefined,
            undefined,
            //
            false,
            //
            MockStructView
         );
      });

      const temp_allocator = new TlsfAllocator(new ArrayBuffer(8192), 0, 8192);

      const create_source_view = (id: number, name: string): MockStructView => {
         const source_buffer = new ArrayBuffer(MockStructView.z_$schema.total_size);
         const view = new MockStructView(source_buffer, 0, temp_allocator);

         view.id = id;
         view.name.value = name;

         return view;
      };

      it('should initialize with size 0', () => {
         expect(dyn_map.size).to_be(0, 'initially created string-of map should have size 0');
      });

      it('should set and get a value, performing a deep copy', () => {
         const source_view = create_source_view(101, 'alpha');
         dyn_map.set('key1', source_view);

         expect(dyn_map.size).to_be(1, 'map size should be 1 after adding a string-keyed struct');
         expect(dyn_map.has('key1')).to_be(true, 'string key should be found after set');

         const retrieved_view = dyn_map.get('key1');
         expect(retrieved_view).to_be_defined('retrieved struct view should exist');
         expect(retrieved_view!.id).to_be(101, 'struct member id should be preserved through map copy');
         expect(retrieved_view!.name.value).to_be('alpha', 'struct sub-dynamic string should be preserved through map copy');

         source_view.id = 999;
         source_view.name.value = 'changed';

         const retrieved_view_again = dyn_map.get('key1')!;
         expect(retrieved_view_again.id).to_be(101, 'persistence check: member id in map should not reflect source changes');
         expect(retrieved_view_again.name.value).to_be('alpha', 'persistence check: member sub-dynamic name should not reflect source changes');

         source_view.free();
      });

      it('should update an existing value and free old value data', () => {
         const view1 = create_source_view(1, 'one');
         dyn_map.set('key1', view1);

         const old_name_ptr = dyn_map.get('key1')!.name.z_$control_block_ptr;
         expect(old_name_ptr).not.to_be(NULLPTR, 'sanity check: element struct string pointer should be valid');

         const view2 = create_source_view(2, 'two');
         dyn_map.set('key1', view2);

         expect(dyn_map.size).to_be(1, 'map size should remain 1 after updating existing string key');
         const retrieved = dyn_map.get('key1')!;
         expect(retrieved.id).to_be(2, 'retrieved struct member id should reflect update');
         expect(retrieved.name.value).to_be('two', 'retrieved struct sub-dynamic name should reflect update');

         const test_alloc = allocator.allocate(10);
         allocator.free(test_alloc);
         view1.free();
         view2.free();
      });

      it('should return undefined for non-existent keys', () => {
         expect(dyn_map.get('non-existent-key')).to_be_undefined('OOB lookup for string key should return undefined');
      });

      it('should delete a key-value pair and free associated memory', () => {
         dyn_map.emplace('key_to_delete').id = 1;
         expect(dyn_map.size).to_be(1, 'sanity check: map size should be 1 before delete');

         const was_deleted = dyn_map.delete('key_to_delete');
         expect(was_deleted).to_be(true, 'delete should return true for existing string key');
         expect(dyn_map.size).to_be(0, 'map size should be 0 after string key deletion');
         expect(dyn_map.has('key_to_delete')).to_be(false, 'key should no longer exist in map after deletion');

         const was_deleted_again = dyn_map.delete('key_to_delete');
         expect(was_deleted_again).to_be(false, 'delete should return false for already deleted string key');
      });


      it('should clear all items and free their memory', () => {
         dyn_map.emplace('a').id = 1;
         dyn_map.emplace('b').id = 2;
         expect(dyn_map.size).to_be(2, 'sanity check: map size should be 2 before clear');

         dyn_map.clear();
         expect(dyn_map.size).to_be(0, 'map size should be 0 after clear()');
         expect(dyn_map.has('a')).to_be(false, 'keys should be removed after clear()');
         expect(dyn_map.has('b')).to_be(false, 'keys should be removed after clear()');
      });

      it('should free the entire map structure', () => {
         dyn_map.emplace('a').id = 1;
         dyn_map.emplace('b').id = 2;
         const control_ptr = dyn_map.z_$control_block_ptr;
         expect(control_ptr).not.to_be(NULLPTR, 'control block pointer should be valid before free');

         dyn_map.free();
         const control_ptr_after_free = dyn_map.z_$control_block_ptr;
         expect(control_ptr_after_free).to_be(NULLPTR, 'control pointer should be nullified after map free()');
         expect(dyn_map.size).to_be(0, 'map size should be reset after free()');
      });

      it('should allow being cleared and then immediately reused', () => {
         dyn_map.emplace('a').id = 1;
         dyn_map.emplace('b').id = 2;
         dyn_map.clear();
         expect(dyn_map.size).to_be(0, 'sanity check: map cleared before reuse');

         const new_view = dyn_map.emplace('c');
         new_view.id = 3;
         new_view.name.value = 'three';

         expect(dyn_map.size).to_be(1, 'map size should increase correctly after clear-and-reuse');
         expect(dyn_map.has('c')).to_be(true, 'new string key c should exist after reuse');
         expect(dyn_map.get('c')!.id).to_be(3, 'reused element data integrity check');
      });

      it('multiple instances should not interfere', () => {
         const map1 = new DynamicMapStringOf(
            view_container_buffer,
            0,
            allocator,
            //
            undefined,
            undefined,
            //
            false,
            //
            MockStructView
         );

         const map2 = new DynamicMapStringOf(
            view_container_buffer,
            POINTER_SIZE,
            allocator,
            //
            undefined,
            undefined,
            //
            false,
            //
            MockStructView
         );

         const v_a = map1.emplace('a');
         v_a.id = 1;
         v_a.name.value = 'one';

         const v_x = map2.emplace('x');
         v_x.id = 101;
         v_x.name.value = 'alpha';

         const v_y = map2.emplace('y');
         v_y.id = 102;
         v_y.name.value = 'beta';

         expect(map1.size).to_be(1, 'map 1 size should be tracked independently');
         expect(map2.size).to_be(2, 'map 2 size should be tracked independently');
         expect(map1.get('a')!.id).to_be(1, 'map 1 should contain its own string-keyed data');
         expect(map2.get('y')!.id).to_be(102, 'map 2 should contain its own string-keyed data');

         map1.delete('a');
         expect(map1.size).to_be(0, 'map 1 size should update after deletion');
         expect(map2.size).to_be(2, 'map 2 size should remain unchanged after map 1 mutation');
         expect(map2.get('x')!.name.value).to_be('alpha', 'map 2 data integrity should be preserved after map 1 deletion');
      });

      it('should emplace a new value correctly', () => {
         const new_view = dyn_map.emplace('new_key');
         expect(new_view).to_be_defined('emplaced view instance should be created and returned');
         expect(dyn_map.size).to_be(1, 'map size should be 1 after emplace');
         expect(dyn_map.has('new_key')).to_be(true, 'string key should be present after emplace');

         new_view.id = 42;
         new_view.name.value = 'emplaced';

         const retrieved = dyn_map.get('new_key')!;
         expect(retrieved.id).to_be(42, 'data updated through emplaced view should be persisted in map');
         expect(retrieved.name.value).to_be('emplaced', 'sub-dynamic data updated through emplaced view should be persisted in map');
      });

      describe('key and value edge cases', () => {
         it('should handle empty string as a key', () => {
            dyn_map.emplace('').id = 1;
            expect(dyn_map.size).to_be(1, 'map should support empty string as key');
            expect(dyn_map.has('')).to_be(true, 'empty key inclusion check');
            expect(dyn_map.get('')!.id).to_be(1, 'empty key lookup check');
            dyn_map.emplace('a');
            expect(dyn_map.has('')).to_be(true, 'empty key persistence check');

            dyn_map.delete('');
            expect(dyn_map.has('')).to_be(false, 'empty key removed after deletion');
            expect(dyn_map.size).to_be(1, 'remaining entries should be preserved after empty key delete');
         });

         it('should handle whitespace-only strings as keys', () => {
            const key = '   \t   \n ';

            dyn_map.emplace(key).id = 1;
            expect(dyn_map.size).to_be(1, 'map should support whitespace keys');
            expect(dyn_map.has(key)).to_be(true, 'whitespace key inclusion check');
            expect(dyn_map.get(key)!.id).to_be(1, 'whitespace key lookup check');
         });

         it('should handle extremely long keys', () => {
            const long_key = 'a'.repeat(1000);
            dyn_map.emplace(long_key).id = 1;

            expect(dyn_map.has(long_key)).to_be(true, 'very long string key should be supported');
            expect(dyn_map.get(long_key)!.id).to_be(1, 'very long string key lookup check');

            dyn_map.delete(long_key);
            expect(dyn_map.has(long_key)).to_be(false, 'very long string key should be removed cleanly');
         });

         it('should handle values with very large dynamic string content', () => {
            const large_string = 'b'.repeat(5000);
            dyn_map.emplace('large_value').name.value = large_string;

            const retrieved = dyn_map.get('large_value')!;
            expect(retrieved).to_be_defined('entry with large sub-dynamic data retrieved');
            expect(retrieved.name.value).to_be(large_string, 'large string content in map entry should match exactly');
         });

         it('should correctly replace a value with one of a different dynamic size', () => {
            const key = 'size_swap';
            const view = dyn_map.emplace(key);

            view.id = 1;
            view.name.value = 'small';

            view.id = 2;
            view.name.value = 'this is a much larger string value';

            expect(dyn_map.get(key)!.name.value).to_be('this is a much larger string value', 'sub-dynamic value in map entry should grow correctly');
            expect(dyn_map.get(key)!.id).to_be(2, 'member value in same entry should remain correct');

            view.id = 3;
            view.name.value = 'tiny';

            expect(dyn_map.get(key)!.name.value).to_be('tiny', 'sub-dynamic value in map entry should shrink correctly');
            expect(dyn_map.get(key)!.id).to_be(3, 'member data after element shrink should remain correct');
         });

      });

      describe('rehashing and collision scenarios', () => {
         const colliding_keys = ['Aa', 'BB', 'FB', 'Ea'];

         it('should handle keys that cause hash collisions', () => {
            dyn_map.emplace(colliding_keys[0]!).id = 1;
            dyn_map.emplace(colliding_keys[1]!).id = 2;
            dyn_map.emplace('non-colliding').id = 3;

            expect(dyn_map.size).to_be(3, 'map size should be 3 despite hash collisions');
            expect(dyn_map.get(colliding_keys[0]!)!.id).to_be(1, 'correct data for collision key 1');
            expect(dyn_map.get(colliding_keys[1]!)!.id).to_be(2, 'correct data for collision key 2');
            expect(dyn_map.get('non-colliding')!.id).to_be(3, 'standard key retrieval unaffected by other collisions');
         });

         it('should correctly delete items from the middle of a collision chain', () => {
            dyn_map.emplace(colliding_keys[0]!).id = 1;
            dyn_map.emplace(colliding_keys[1]!).id = 2;
            dyn_map.emplace(colliding_keys[2]!).id = 3;

            expect(dyn_map.size).to_be(3, 'sanity check: map size 3 with 3 colliding keys');
            expect(dyn_map.delete(colliding_keys[1]!)).to_be(true, 'should successfully delete entry from middle of collision chain');
            expect(dyn_map.size).to_be(2, 'map size should be 2 after middle chain deletion');

            expect(dyn_map.has(colliding_keys[1]!)).to_be(false, 'deleted collision key should be missing');
            expect(dyn_map.has(colliding_keys[0]!)).to_be(true, 'sibling in collision chain should persist');
            expect(dyn_map.has(colliding_keys[2]!)).to_be(true, 'sibling in collision chain should persist');
            expect(dyn_map.get(colliding_keys[0]!)!.id).to_be(1, 'lookup integrity for chain sibling 1');
            expect(dyn_map.get(colliding_keys[2]!)!.id).to_be(3, 'lookup integrity for chain sibling 2');
         });

         it('should handle rehashing with collision chains present', () => {
            dyn_map.emplace(colliding_keys[0]!).id = 1;
            dyn_map.emplace(colliding_keys[1]!).id = 2;

            for (let i = 0; i < 20; i++) {
               const view = dyn_map.emplace(`key_${i}`);

               view.id = 100 + i;
               view.name.value = `val_${i}`;
            }

            expect(dyn_map.size).to_be(22, 'map size should be 22 after rehash with existing collisions');
            expect(dyn_map.get(colliding_keys[0]!)!.id).to_be(1, 'collision data 1 should survive rehash');
            expect(dyn_map.get(colliding_keys[1]!)!.id).to_be(2, 'collision data 2 should survive rehash');
            expect(dyn_map.get('key_15')!.id).to_be(115, 'standard data should survive rehash');
         });

         it('should handle rehashing with many deletions', () => {
            const count = 30;

            for (let i = 0; i < count; i++) {
               const view = dyn_map.emplace(`key_${i}`);

               view.id = i;
               view.name.value = `val_${i}`;
            }

            for (let i = 0; i < count; i += 2) {
               dyn_map.delete(`key_${i}`);
            }

            expect(dyn_map.size).to_be(count / 2, 'map size should reflect partial deletions');

            for (let i = 0; i < count; i++) {
               const view = dyn_map.emplace(`new_key_${i}`);

               view.id = 100 + i;
               view.name.value = `new_val_${i}`;
            }

            for (let i = 1; i < count; i += 2) {
               expect(dyn_map.has(`key_${i}`)).to_be(true, `retained original key_${i} check`);
               expect(dyn_map.get(`key_${i}`)!.id).to_be(i, `retained original key_${i} value integrity`);
            }

            for (let i = 0; i < count; i++) {
               expect(dyn_map.has(`new_key_${i}`)).to_be(true, `new entry key_${i} check`);
               expect(dyn_map.get(`new_key_${i}`)!.id).to_be(100 + i, `new entry key_${i} value integrity`);
            }
         });
      });

      describe('stress and chaos tests', () => {
         it('should function correctly on a fragmented memory pool', () => {
            const frags: Pointer[] = [];

            for (let i = 0; i < 100; i++) {
               frags.push(allocator.allocate(16 + (i % 5) * 4));
            }

            for (let i = 0; i < 100; i += 2) {
               allocator.free(frags[i]!);
            }

            dyn_map.emplace('test1').id = 1;
            dyn_map.emplace('test2').id = 2;

            expect(dyn_map.size).to_be(2, 'map should function correctly in a heavily fragmented heap');
            expect(dyn_map.get('test1')!.id).to_be(1, 'lookup integrity on fragmented heap');

            for (let i = 1; i < 100; i += 2) {
               allocator.free(frags[i]!);
            }
         });

         it('should pass a "chaos" test of random operations', () => {
            const native_map = new Map<string, { id: number; name: string; }>();

            const key_pool = Array.from({ length: 50 }, (_, i) => `key_${i}`);
            const operations = 5000;

            for (let i = 0; i < operations; i++) {
               const op_type = Math.random();
               const key = key_pool[Math.floor(Math.random() * key_pool.length)]!;

               if (op_type < 0.5) {
                  const id = Math.floor(Math.random() * 1000);
                  const name = `val_${id}`;
                  const view = dyn_map.emplace(key);

                  view.id = id;
                  view.name.value = name;

                  native_map.set(
                     key,
                     {
                        id,
                        name
                     }
                  );
               } else if (op_type < 0.8) {
                  dyn_map.delete(key);

                  native_map.delete(key);
               } else {
                  const expected_exists = native_map.has(key);
                  expect(dyn_map.has(key)).to_be(expected_exists, `chaos test: existence mismatch for ${key}`);

                  if (expected_exists) {
                     const expected_val = native_map.get(key)!;
                     const actual_val = dyn_map.get(key)!;
                     expect(actual_val.id).to_be(expected_val.id, `chaos test: value mismatch for ${key}`);
                     expect(actual_val.name.value).to_be(expected_val.name, `chaos test: sub-dynamic mismatch for ${key}`);
                  }
               }
            }

            expect(dyn_map.size).to_be(native_map.size, 'final map size should match native oracle after chaos sequence');

            for (const [key, value] of native_map.entries()) {
               expect(dyn_map.has(key)).to_be(true, `final chaos check: key ${key} should still exist`);

               const actual_val = dyn_map.get(key)!;
               expect(actual_val.id).to_be(value.id, `final chaos check: member id mismatch for ${key}`);
               expect(actual_val.name.value).to_be(value.name, `final chaos check: sub-dynamic data mismatch for ${key}`);
            }
         });
      });

      describe('deep equality and hashing', () => {
         let other_map: DynamicMapStringOf<MockStructView>;

         before_each(() => {
            other_map = new DynamicMapStringOf(
               new ArrayBuffer(256),
               0,
               allocator,
               //
               undefined,
               undefined,
               //
               false,
               //
               MockStructView
            );
         });

         it('should be equal if all structs are deep equal', () => {
            dyn_map.set('a', create_source_view(1, 'A'));
            other_map.set('a', create_source_view(1, 'A'));

            expect(dyn_map.z_$equals(other_map)).to_be(true, 'string-of maps with deep-equal struct values should be equal');
            expect(dyn_map.z_$hash()).to_be(other_map.z_$hash(), 'hashes for identical string-of maps should match');
         });

         it('should not be equal if a struct value differs', () => {
            dyn_map.set('a', create_source_view(1, 'A'));
            other_map.set('a', create_source_view(1, 'B'));

            expect(dyn_map.z_$equals(other_map)).to_be(false, 'string-of maps with different struct property data should not be equal');
         });
      });
   });
}