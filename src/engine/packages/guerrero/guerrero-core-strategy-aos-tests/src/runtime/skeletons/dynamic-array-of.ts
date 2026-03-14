'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/skeletons/dynamic-array-of.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IView, Pointer, SchemaLayout, IViewConstructor, IHashable, IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { NULLPTR, LITTLE_ENDIAN, POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { DynamicArrayOf } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/array/dynamic-array-of';
import { DynamicString } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/dynamic-string';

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

   z_$owner_constructor?: IViewConstructor<IView> | undefined;
   z_$owner_allocation_ptr?: number | undefined;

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

   [Symbol.dispose](): void {
      this.free();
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

   free(): void {
      this.name.free();
   }

   z_$copy_from(source: MockStructView): void {
      this.id = source.id;
      this.name.value = source.name.value;
   }

   z_$hash(): number {
      return (Math.imul(31, hash_djb2(this.name.value)) + this.id) | 0;
   }

   z_$equals(other: this): boolean {
      return this.id === other.id
         && this.name.value === other.name.value;
   }
}

export function make_test() {
   describe('runtime skeletons - DynamicArrayOf<IView>', () => {
      const ALLOCATOR_POOL_SIZE = 1024 * 64;
      const VIEW_CONTAINER_BUFFER_SIZE = 256;

      let allocator: IAllocator;
      let view_container_buffer: ArrayBuffer;
      let dyn_array: DynamicArrayOf<MockStructView>;
      let temp_allocator: IAllocator;

      before_each(() => {
         const allocator_pool_buffer = new ArrayBuffer(ALLOCATOR_POOL_SIZE);
         allocator = new TlsfAllocator(allocator_pool_buffer, 0, ALLOCATOR_POOL_SIZE);
         view_container_buffer = new ArrayBuffer(VIEW_CONTAINER_BUFFER_SIZE);

         dyn_array = new DynamicArrayOf(
            view_container_buffer,
            0,
            allocator,
            //
            undefined,
            undefined,
            //
            false,
            //
            MockStructView as IViewConstructor<MockStructView>
         );

         temp_allocator = new TlsfAllocator(new ArrayBuffer(16384), 0, 16384);
      });

      const create_source_view = (id: number, name: string): MockStructView => {
         const source_buffer = new ArrayBuffer(MockStructView.z_$schema.total_size);
         const view = new MockStructView(source_buffer, 0, temp_allocator);

         view.id = id;
         view.name.value = name;

         return view;
      };

      it('should initialize as an empty array', () => {
         expect(dyn_array.length).to_be(0, 'initial length should be zero');
         expect(dyn_array.get(0)).to_be_undefined('index access on empty array should return undefined');
         expect(dyn_array.z_$control_block_ptr).to_be(NULLPTR, 'control block pointer should be null when empty');
      });

      it('should push new views and perform a deep copy of their data', () => {
         const source_view = create_source_view(10, 'alpha');

         dyn_array.push(source_view);

         expect(dyn_array.length).to_be(1, 'length should be 1 after push');

         const view_in_array = dyn_array.get(0)!;
         expect(view_in_array).to_be_defined('element view at index 0 should exist');
         expect(view_in_array.id).to_be(10, 'primitive member value should be copied');
         expect(view_in_array.name.value).to_be('alpha', 'dynamic string sub-property should be deep copied');

         source_view.id = 99;
         source_view.name.value = 'beta';

         const view_in_array_again = dyn_array.get(0)!;
         expect(view_in_array_again.id).to_be(10, 'persistence check: member id should not change when source changes');
         expect(view_in_array_again.name.value).to_be('alpha', 'persistence check: sub-dynamic data should not change when source changes');
      });

      it('should get and set views by index, performing a deep copy', () => {
         const source_view1 = create_source_view(1, 'one');
         const source_view2 = create_source_view(2, 'two');
         dyn_array.push(source_view1, source_view2);

         const retrieved_view = dyn_array.get(0)!;
         expect(retrieved_view.id).to_be(1, 'retrieved element 0 id should match');
         expect(retrieved_view.name.value).to_be('one', 'retrieved element 0 name should match');

         const new_source_view = create_source_view(99, 'ninety-nine');

         const set_success = dyn_array.set(0, new_source_view);
         expect(set_success).to_be(true, 'set operation on valid index should return true');
         expect(dyn_array.length).to_be(2, 'array length should remain unchanged after index set');

         const updated_view_in_array = dyn_array.get(0)!;
         expect(updated_view_in_array.id).to_be(99, 'element at index 0 should have updated id');
         expect(updated_view_in_array.name.value).to_be('ninety-nine', 'element at index 0 should have updated sub-dynamic data');

         const oob_index = 10;
         const growth_success = dyn_array.set(oob_index, new_source_view);
         expect(growth_success).to_be(true, 'set operation on out-of-bounds index should return true (auto-growth)');
         expect(dyn_array.length).to_be(oob_index + 1, 'length should grow to accommodate obb index');
      });

      it('should remove and return the last element with pop, transferring ownership', () => {
         const v1 = create_source_view(1, 'one');
         const v2 = create_source_view(2, 'two');
         dyn_array.push(v1, v2);
         expect(dyn_array.length).to_be(2, 'sanity check: initial length should be 2');

         const popped_view = dyn_array.pop();
         expect(popped_view).to_be_defined('popped element should not be undefined');
         expect(popped_view!.id).to_be(2, 'popped element id should match the former last element');
         expect(popped_view!.name.value).to_be('two', 'popped element sub-dynamic data should match');
         expect(dyn_array.length).to_be(1, 'length should decrease by 1 after pop');
         expect(dyn_array.get(1)).to_be_undefined('former last index should now be undefined');

         const popped_view_name_ptr = popped_view!.name.z_$control_block_ptr;
         /// #if IS_SAFETY_ENABLED
         expect(allocator.is_valid_memory_range(popped_view_name_ptr, 1)).to_be(true, 'popped item sub-dynamic data should still be valid after pop (ownership transfer)');
         /// #endif

         popped_view!.free();
         /// #if IS_SAFETY_ENABLED
         expect(allocator.is_valid_memory_range(popped_view_name_ptr, 1)).to_be(false, 'popped item data should be freed after calling .free() on the returned view');
         /// #endif

         const popped_view_2 = dyn_array.pop();
         expect(popped_view_2!.id).to_be(1, 'second pop should return the remaining first element');
         expect(dyn_array.length).to_be(0, 'length should be 0 after popping all elements');
         popped_view_2!.free();

         expect(dyn_array.pop()).to_be_undefined('pop on empty array should return undefined');
      });

      describe('splice', () => {
         it('should remove elements, returning deep copies and shifting remaining elements', () => {
            const v1 = create_source_view(1, 'A');
            const v2 = create_source_view(2, 'B');
            const v3 = create_source_view(3, 'C');
            const v4 = create_source_view(4, 'D');

            dyn_array.push(v1, v2, v3, v4);

            const removed = dyn_array.splice(1, 2);

            expect(dyn_array.length).to_be(2, 'length update');
            expect(dyn_array.get(0)!.id).to_be(1, 'index 0 remains A');
            expect(dyn_array.get(1)!.id).to_be(4, 'index 1 became D (shifted)');

            expect(removed.length).to_be(2, 'returned array length');
            expect(removed[0]!.id).to_be(2, 'removed[0] is B');
            expect(removed[1]!.id).to_be(3, 'removed[1] is C');

            expect(removed[0]!.name.z_$control_block_ptr).not.to_be(NULLPTR, 'returned copy has its own memory');

            for (const r of removed) {
               r.free();
            }
         });

         it('should insert elements at the specified index', () => {
            const v1 = create_source_view(1, 'A');
            const v2 = create_source_view(2, 'B');
            dyn_array.push(v1, v2);

            const vNew = create_source_view(99, 'Inserted');

            const removed = dyn_array.splice(1, 0, vNew);

            expect(removed.length).to_be(0, 'nothing removed');
            expect(dyn_array.length).to_be(3, 'length increased');
            expect(dyn_array.get(0)!.id).to_be(1);
            expect(dyn_array.get(1)!.id).to_be(99, 'inserted at index 1');
            expect(dyn_array.get(2)!.id).to_be(2, 'B shifted to index 2');
         });

         it('should replace elements (remove and insert)', () => {
            const v1 = create_source_view(1, 'A');
            const v2 = create_source_view(2, 'B');
            dyn_array.push(v1, v2);

            const vNew = create_source_view(99, 'Replacement');

            const removed = dyn_array.splice(0, 1, vNew);

            expect(removed.length).to_be(1);
            expect(removed[0]!.id).to_be(1);
            expect(dyn_array.length).to_be(2);
            expect(dyn_array.get(0)!.id).to_be(99);
            expect(dyn_array.get(1)!.id).to_be(2);

            removed[0]!.free();
         });
      });

      it('should free old elements when using z_$copy_from to prevent memory leaks', () => {
         dyn_array.push(create_source_view(1, 'leaked?'));
         dyn_array.push(create_source_view(2, 'hope not'));

         const string_ptr_1 = dyn_array.get(0)!.name.z_$control_block_ptr;
         const string_ptr_2 = dyn_array.get(1)!.name.z_$control_block_ptr;
         expect(string_ptr_1).not.to_be(NULLPTR, 'sanity check: internal string 1 pointer should be set');
         expect(string_ptr_2).not.to_be(NULLPTR, 'sanity check: internal string 2 pointer should be set');

         dyn_array.z_$copy_from([]);

         expect(dyn_array.length).to_be(0, 'array should be cleared via z_$copy_from');
         /// #if IS_SAFETY_ENABLED
         expect(allocator.is_valid_memory_range(string_ptr_1, 1)).to_be(false, 'former element 0 sub-dynamic data should be freed during copy_from overwrite');
         expect(allocator.is_valid_memory_range(string_ptr_2, 1)).to_be(false, 'former element 1 sub-dynamic data should be freed during copy_from overwrite');
         /// #endif
      });

      it('should be iterable and support spread syntax', () => {
         const sources = [
            create_source_view(1, 'a'),
            create_source_view(2, 'b'),
            create_source_view(3, 'c'),
         ];
         dyn_array.push(...sources);

         const collected: { id: number, name: string; }[] = [];

         for (const item of dyn_array) {
            collected.push({
               id: item.id,
               name: item.name.value
            });
         }

         expect(collected).to_equal([
            { id: 1, name: 'a' },
            { id: 2, name: 'b' },
            { id: 3, name: 'c' },
         ], 'for...of iterator should yield elements in order');

         const spread_array = [...dyn_array];
         expect(spread_array.length).to_be(3, 'spread array length should match original');
         expect(spread_array[1]!.id).to_be(2, 'spread array element content match');
         expect(spread_array[1]!.name.value).to_be('b', 'spread array element sub-dynamic match');
      });

      describe('indexOf and includes', () => {
         before_each(() => {
            dyn_array.push(create_source_view(10, 'A'));
            dyn_array.push(create_source_view(20, 'B'));
            dyn_array.push(create_source_view(30, 'C'));
            dyn_array.push(create_source_view(20, 'B')); // duplicate
         });

         it('should find the first index of a struct using z_$equals', () => {
            const search_for = create_source_view(20, 'B');
            expect(dyn_array.indexOf(search_for)).to_be(1, 'should find index of first matching element');
         });

         it('should return -1 if the struct is not found', () => {
            const search_for = create_source_view(99, 'Z');
            expect(dyn_array.indexOf(search_for)).to_be(-1, 'should return -1 for non-existent value');
         });

         it('should respect the fromIndex parameter', () => {
            const search_for = create_source_view(20, 'B');
            expect(dyn_array.indexOf(search_for, 2)).to_be(3, 'should find second occurrence when starting search at index 2');
         });

         it('should return true from includes() if the struct exists', () => {
            const search_for = create_source_view(30, 'C');
            expect(dyn_array.includes(search_for)).to_be(true, 'includes should return true for existing element');
         });

         it('should return false from includes() if the struct does not exist', () => {
            const search_for = create_source_view(99, 'Z');
            expect(dyn_array.includes(search_for)).to_be(false, 'includes should return false for missing element');
         });
      });

      it('should free all memory, including nested dynamic data, when free() is called', () => {
         const v1 = create_source_view(1, "item one");
         const v2 = create_source_view(2, "item two");
         dyn_array.push(v1, v2);

         const control_ptr = dyn_array.z_$control_block_ptr;
         const elements_ptr = dyn_array.z_$get_elements_buffer_ptr();
         const str1_ptr = dyn_array.get(0)!.name.z_$control_block_ptr;
         const str2_ptr = dyn_array.get(1)!.name.z_$control_block_ptr;

         expect(control_ptr).not.to_be(NULLPTR, 'control block should be allocated');
         expect(elements_ptr).not.to_be(NULLPTR, 'elements buffer should be allocated');
         expect(str1_ptr).not.to_be(NULLPTR, 'internal sub-dynamic 1 should be allocated');
         expect(str2_ptr).not.to_be(NULLPTR, 'internal sub-dynamic 2 should be allocated');

         dyn_array.free();

         expect(dyn_array.z_$control_block_ptr).to_be(NULLPTR, 'control pointer should be nullified after free');
         expect(dyn_array.length).to_be(0, 'length should be reset to 0 after free');

         const new_alloc = allocator.allocate(1);
         expect(new_alloc).not.to_be(NULLPTR, 'allocator should remain functional after complex array destruction');
         allocator.free(new_alloc);
      });

      it('should handle multiple instances without interference', () => {
         const arr1 = new DynamicArrayOf(
            view_container_buffer,
            0,
            allocator,
            //
            undefined,
            undefined,
            //
            false,
            //
            MockStructView as IViewConstructor<MockStructView>
         );

         const arr2 = new DynamicArrayOf(
            view_container_buffer,
            POINTER_SIZE,
            allocator,
            //
            undefined,
            undefined,
            //
            false,
            //
            MockStructView as IViewConstructor<MockStructView>
         );

         arr1.push(create_source_view(1, 'a1'));
         arr1.push(create_source_view(2, 'a2'));

         arr2.push(create_source_view(101, 'b1'));
         arr2.push(create_source_view(102, 'b2'));
         arr2.push(create_source_view(103, 'b3'));

         expect(arr1.length).to_be(2, 'arr1 length should be independent');
         expect(arr2.length).to_be(3, 'arr2 length should be independent');
         expect(arr1.get(1)!.name.value).to_be('a2', 'arr1 element data should be correct');
         expect(arr2.get(2)!.name.value).to_be('b3', 'arr2 element data should be correct');

         arr1.pop()!.free();
         expect(arr1.length).to_be(1, 'arr1 length should decrease after pop');
         expect(arr2.length).to_be(3, 'arr2 length should remain unchanged after arr1 pop');
         expect(arr1.get(0)!.id).to_be(1, 'arr1 preserved element should be correct');

         arr2.free();
         expect(arr2.length).to_be(0, 'arr2 length should be 0 after free');
         expect(arr1.length).to_be(1, 'arr1 should persist after sister array free');
         expect(arr1.get(0)!.id).to_be(1, 'arr1 data integrity after sister free');
         expect(arr1.get(0)!.name.value).to_be('a1', 'arr1 sub-dynamic data integrity after sister free');
      });

      describe('deep equality and hashing', () => {
         let other_array: DynamicArrayOf<MockStructView>;

         before_each(() => {
            const other_buf = new ArrayBuffer(POINTER_SIZE);

            other_array = new DynamicArrayOf(
               other_buf,
               0,
               allocator,
               //
               undefined,
               undefined,
               //
               false,
               //
               MockStructView as IViewConstructor<MockStructView>
            );
         });

         it('should be equal if contents and order match', () => {
            dyn_array.push(create_source_view(1, 'A'));
            dyn_array.push(create_source_view(2, 'B'));

            other_array.push(create_source_view(1, 'A'));
            other_array.push(create_source_view(2, 'B'));

            expect(dyn_array.z_$equals(other_array)).to_be(true, 'arrays with deep-equal elements in same order should be equal');
            expect(dyn_array.z_$hash()).to_be(other_array.z_$hash(), 'hashes for identical arrays should match');
         });

         it('should not be equal if order differs', () => {
            dyn_array.push(create_source_view(1, 'A'));
            dyn_array.push(create_source_view(2, 'B'));

            other_array.push(create_source_view(2, 'B'));
            other_array.push(create_source_view(1, 'A'));

            expect(dyn_array.z_$equals(other_array)).to_be(false, 'arrays with different element order should not be equal');
            expect(dyn_array.z_$hash()).not.to_be(other_array.z_$hash(), 'hashes for different order should differ');
         });

         it('should not be equal if values differ', () => {
            dyn_array.push(create_source_view(1, 'A'));
            other_array.push(create_source_view(1, 'C'));

            expect(dyn_array.z_$equals(other_array)).to_be(false, 'arrays with different element values should not be equal');
         });
      });
   });
}