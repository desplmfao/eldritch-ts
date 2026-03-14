'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/skeletons/fixed-array-of.ts
 */

import { describe, it, expect, before_each, spy_on } from '@eldritch-engine/test/index';

import type { IView, Pointer, SchemaLayout, IHashable, IAllocator } from '@eldritch-engine/type-utils/guerrero/index';
import { hash_djb2 } from '@eldritch-engine/utils/hash';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { LITTLE_ENDIAN } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { DynamicString } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/dynamic-string';
import { FixedArrayOf } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/fixed/array/fixed-array-of';

export class MockNestedStruct implements IView, IHashable {
   static readonly z_$schema: SchemaLayout = {
      class_name: MockNestedStruct.name,
      total_size: 8,
      alignment: 4,
      has_dynamic_data: true,
      properties: [
         {
            property_key: 'id',
            type: 'u32',
            offset: 0,
            size: 4,
            alignment: 4,
            order: 0,
            start_line: 0,
            start_column: 0,
            start_offset: 0,
            end_line: 0,
            end_column: 0,
            end_offset: 0,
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
            property_key: 'tag',
            type: 'str',
            offset: 4,
            size: 4,
            alignment: 4,
            order: 1,
            start_line: 0,
            start_column: 0,
            start_offset: 0,
            end_line: 0,
            end_column: 0,
            end_offset: 0,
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
   readonly z_$byte_offset: Pointer;
   readonly z_$allocator: IAllocator;

   z_$tag_view?: DynamicString;

   constructor(
      buffer: ArrayBufferLike,
      byte_offset: Pointer,
      allocator: IAllocator
   ) {
      this.z_$buffer = buffer;
      this.z_$byte_offset = byte_offset;
      this.z_$allocator = allocator;
      this.z_$view = new DataView(buffer);
   }

   get id(): number {
      return this.z_$view.getUint32(this.z_$byte_offset, LITTLE_ENDIAN);
   }

   set id(v: number) {
      this.z_$view.setUint32(this.z_$byte_offset, v, LITTLE_ENDIAN);
   }

   get tag(): string {
      if (!this.z_$tag_view) {
         this.z_$tag_view = new DynamicString(
            this.z_$buffer,
            this.z_$byte_offset + 4,
            this.z_$allocator,
            //
            undefined,
            undefined,
            //
            false
         );
      } else {
         this.z_$tag_view.z_$byte_offset = this.z_$byte_offset + 4;
      }

      return this.z_$tag_view.value;
   }

   set tag(v: string) {
      if (!this.z_$tag_view) {
         this.z_$tag_view = new DynamicString(
            this.z_$buffer,
            this.z_$byte_offset + 4,
            this.z_$allocator,
            //
            undefined,
            undefined,
            //
            false
         );
      } else {
         this.z_$tag_view.z_$byte_offset = this.z_$byte_offset + 4;
      }

      this.z_$tag_view.value = v;
   }

   z_$copy_from(source: MockNestedStruct): void {
      this.id = source.id;
      this.tag = source.tag;
   }

   z_$hash(): number {
      let hash = 17;

      hash = (hash * 31 + (this.id ?? 0)) | 0;
      hash = (hash * 31 + hash_djb2(this.tag ?? '')) | 0;

      return hash;
   }

   z_$equals(other: MockNestedStruct): boolean {
      return this.id === other.id
         && this.tag === other.tag;
   }

   free(): void {
      this.z_$tag_view?.free();
   }

   [Symbol.dispose](): void {
      this.free();
   }
}

export class MockFixedArrayOfNestedStructs extends FixedArrayOf<MockNestedStruct, 2> {
   static override readonly z_$schema: SchemaLayout = {
      class_name: MockFixedArrayOfNestedStructs.name,
      total_size: 16,
      alignment: MockNestedStruct.z_$schema.alignment,
      has_dynamic_data: true,
      properties: []
   };

   constructor(
      buffer: ArrayBufferLike,
      byte_offset: Pointer,
      allocator: IAllocator
   ) {
      super(
         buffer,
         byte_offset,
         allocator,
         //
         undefined,
         undefined,
         //
         false,
         //
         MockNestedStruct,
         2
      );
   }
}

export function make_test() {
   describe('runtime skeletons - FixedArrayOf', () => {
      let allocator: IAllocator;
      let test_view_buffer: ArrayBuffer;
      let struct_array: MockFixedArrayOfNestedStructs;
      let temp_allocator: IAllocator;

      before_each(() => {
         const allocator_pool_buffer = new ArrayBuffer(1024 * 16);
         allocator = new TlsfAllocator(allocator_pool_buffer);
         test_view_buffer = new ArrayBuffer(256);
         struct_array = new MockFixedArrayOfNestedStructs(test_view_buffer, 0, allocator);
         temp_allocator = new TlsfAllocator(new ArrayBuffer(16384));
      });

      const create_source_view = (id: number, tag: string): MockNestedStruct => {
         const source_buffer = new ArrayBuffer(MockNestedStruct.z_$schema.total_size);
         const view = new MockNestedStruct(source_buffer, 0, temp_allocator);
         view.id = id;
         view.tag = tag;
         return view;
      };

      it('should initialize with correct length', () => {
         expect(struct_array.length).to_be(2, 'fixed array should have length 2');
      });

      it('should allow getting and setting struct elements (deep copy)', () => {
         const source_struct = create_source_view(101, 'source');

         struct_array.set(0, source_struct);

         expect(struct_array.get(0)!.id).to_be(101, 'element primitive data should be copied');
         expect(struct_array.get(0)!.tag).to_be('source', 'element sub-dynamic data should be deep copied');

         source_struct.id = 202;
         source_struct.tag = 'changed_source';

         expect(struct_array.get(0)!.id).to_be(101, 'persistence check: array element id should not track source changes');
         expect(struct_array.get(0)!.tag).to_be('source', 'persistence check: array element sub-dynamic data should not track source changes');
      });

      describe('indexOf and includes', () => {
         before_each(() => {
            struct_array.set(0, create_source_view(10, 'A'));
            struct_array.set(1, create_source_view(20, 'B'));
         });

         it('should find index of struct with identical values', () => {
            const search_for = create_source_view(20, 'B');
            expect(struct_array.indexOf(search_for)).to_be(1, 'should find index via structural equality');
         });

         it('should return -1 for a struct not in the array', () => {
            const search_for = create_source_view(99, 'Z');
            expect(struct_array.indexOf(search_for)).to_be(-1, 'should return -1 for missing element');
         });

         it('should return true from includes()', () => {
            const search_for = create_source_view(10, 'A');
            expect(struct_array.includes(search_for)).to_be(true, 'includes() should find matching structural value');
         });
      });

      it('free() should call free on its elements if they have a free method', () => {
         struct_array.get(0)!.id = 1;
         struct_array.get(0)!.tag = 'tag1';
         struct_array.get(1)!.id = 2;
         struct_array.get(1)!.tag = 'tag2';

         const free_spy_on_prototype = spy_on(MockNestedStruct.prototype, 'free');
         struct_array.free();

         expect(free_spy_on_prototype).to_have_been_called_times(2, 'exactly 2 recursive free calls expected for 2 struct elements');
         free_spy_on_prototype.mock_restore();
      });

      describe('deep equality and hashing', () => {
         let other_array: MockFixedArrayOfNestedStructs;

         before_each(() => {
            const other_buf = new ArrayBuffer(256);
            other_array = new MockFixedArrayOfNestedStructs(other_buf, 0, allocator);
         });

         it('should be equal if contents and order match', () => {
            struct_array.set(0, create_source_view(1, 'A'));
            struct_array.set(1, create_source_view(2, 'B'));

            other_array.set(0, create_source_view(1, 'A'));
            other_array.set(1, create_source_view(2, 'B'));

            expect(struct_array.z_$equals(other_array)).to_be(true, 'fixed arrays with identical contents in same order should be equal');
            expect(struct_array.z_$hash()).to_be(other_array.z_$hash(), 'hashes for identical fixed arrays should match');
         });

         it('should not be equal if order differs', () => {
            struct_array.set(0, create_source_view(1, 'A'));
            struct_array.set(1, create_source_view(2, 'B'));

            other_array.set(0, create_source_view(2, 'B'));
            other_array.set(1, create_source_view(1, 'A'));

            expect(struct_array.z_$equals(other_array)).to_be(false, 'order mismatch in fixed arrays should result in inequality');
            expect(struct_array.z_$hash()).not.to_be(other_array.z_$hash(), 'hashes should differ for different order in fixed arrays');
         });

         it('should not be equal if values differ', () => {
            struct_array.set(0, create_source_view(1, 'A'));
            other_array.set(0, create_source_view(1, 'Z'));

            expect(struct_array.z_$equals(other_array)).to_be(false, 'value mismatch in elements should result in inequality');
         });
      });
   });
}