'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/skeletons/dynamic-map-primitive-of.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IView, Pointer, SchemaLayout, IHashable, IAllocator } from '@eldritch-engine/type-utils/guerrero/index';
import type { IMemoryViews } from '@eldritch-engine/type-utils/guerrero/views';
import { get_memory_views } from '@eldritch-engine/type-utils/guerrero/views';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { NULLPTR, POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { DynamicString } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/dynamic-string';
import { DynamicMapPrimitiveOf } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/map/dynamic-map-primitive-of';
import { PrimitiveView } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/fixed/fixed-primitive';

import { hash_djb2 } from '@eldritch-engine/utils/hash';

export class MockU32View extends PrimitiveView<number> {
   static override readonly z_$schema: SchemaLayout = {
      class_name: MockU32View.name,
      total_size: 4,
      alignment: 4,
      has_dynamic_data: false,
      properties: []
   };

   override get value(): number {
      return this.z_$views.u32[this.z_$byte_offset >> 2]!;
   }

   override set value(v: number) {
      this.z_$views.u32[this.z_$byte_offset >> 2] = v;
   }
}

export class MockStructValue implements IView, IHashable {
   static readonly z_$schema: SchemaLayout = {
      class_name: MockStructValue.name,
      total_size: 8,
      alignment: 4,
      has_dynamic_data: true,
      properties: []
   };

   readonly z_$view: DataView;
   readonly z_$views: IMemoryViews;
   readonly z_$buffer: ArrayBufferLike;
   z_$byte_offset: Pointer;
   readonly z_$allocator: IAllocator;

   z_$tag_view: DynamicString;

   constructor(
      buffer: ArrayBufferLike,
      byte_offset: Pointer,
      allocator: IAllocator
   ) {
      this.z_$buffer = buffer;
      this.z_$byte_offset = byte_offset;
      this.z_$allocator = allocator;
      this.z_$view = new DataView(buffer);
      this.z_$views = get_memory_views(buffer);

      this.z_$tag_view = new DynamicString(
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
      return this.z_$views.u32[this.z_$byte_offset >> 2]!;
   }

   set id(v: number) {
      this.z_$views.u32[this.z_$byte_offset >> 2] = v;
   }

   get tag(): DynamicString {
      this.z_$tag_view.z_$byte_offset = this.z_$byte_offset + 4;

      return this.z_$tag_view;
   }

   z_$copy_from(source: MockStructValue): void {
      this.id = source.id;
      this.tag.value = source.tag.value;
   }

   z_$hash(): number {
      return (this.id ^ hash_djb2(this.tag.value)) | 0;
   }

   z_$equals(other: this): boolean {
      return this.id === other.id
         && this.tag.value === other.tag.value;
   }

   free(): void {
      this.tag.free();
   }

   [Symbol.dispose](): void {
      this.free();
   }
}

export class MockMapU32ToStruct extends DynamicMapPrimitiveOf<number, MockU32View, MockStructValue> {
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
         MockU32View,
         MockStructValue
      );
   }

   get z_$key_size(): number {
      return 4;
   }

   get z_$key_alignment(): number {
      return 4;
   }

   z_$read_key(views: IMemoryViews, o: Pointer): number {
      return new MockU32View(
         views.data.buffer,
         o,
         undefined,
         //
         undefined,
         undefined,
         //
         false
      ).value;
   }

   z_$write_key(views: IMemoryViews, o: Pointer, v: number): void {
      new MockU32View(
         views.data.buffer,
         o,
         undefined,
         //
         undefined,
         undefined,
         //
         false
      ).value = v;
   }

   z_$hash_key(key: number): number {
      return key | 0;
   }
}

export function make_test() {
   describe('runtime skeletons - DynamicMapPrimitiveOf', () => {
      let allocator: IAllocator;
      let dyn_map: MockMapU32ToStruct;
      let temp_allocator: IAllocator;

      before_each(() => {
         allocator = new TlsfAllocator(new ArrayBuffer(16384));
         dyn_map = new MockMapU32ToStruct(new ArrayBuffer(POINTER_SIZE), 0, allocator);
         temp_allocator = new TlsfAllocator(new ArrayBuffer(16384));
      });

      const create_source_view = (id: number, tag: string): MockStructValue => {
         const source_buffer = new ArrayBuffer(MockStructValue.z_$schema.total_size);
         const view = new MockStructValue(source_buffer, 0, temp_allocator);

         view.id = id;
         view.tag.value = tag;

         return view;
      };

      it('should emplace a new struct and allow modification', () => {
         const view = dyn_map.emplace(101);
         expect(dyn_map.size).to_be(1, 'map size should be 1 after emplacing struct value');
         expect(dyn_map.has(101)).to_be(true, 'primitive key should exist after emplace');
         expect(view).to_be_instance_of(MockStructValue, 'emplaced view should be correct struct type');

         view.id = 42;
         view.tag.value = 'emplaced';

         const retrieved = dyn_map.get(101)!;
         expect(retrieved.id).to_be(42, 'emplaced struct member id should match update');
         expect(retrieved.tag.value).to_be('emplaced', 'emplaced struct sub-dynamic tag should match update');
      });

      it('should set a struct value with deep copy', () => {
         const source = create_source_view(99, 'original');
         dyn_map.set(202, source);
         expect(dyn_map.size).to_be(1, 'map size should be 1 after setting struct value');

         const retrieved = dyn_map.get(202)!;
         expect(retrieved.id).to_be(99, 'primitive member in struct should be copied');
         expect(retrieved.tag.value).to_be('original', 'sub-dynamic property in struct should be deep copied');

         source.tag.value = 'changed';
         expect(dyn_map.get(202)!.tag.value).to_be('original', 'persistence check: destination map struct should not reflect source changes');
      });

      it('should delete a key-value pair and free the struct\'s dynamic data', () => {
         const view = dyn_map.emplace(303);
         view.tag.value = 'to be freed';
         const tag_ptr = view.tag.z_$control_block_ptr;
         expect(tag_ptr).not.to_be(NULLPTR, 'sanity check: struct sub-dynamic pointer should be valid');

         const was_deleted = dyn_map.delete(303);
         expect(was_deleted).to_be(true, 'delete operation on existing key should return true');
         expect(dyn_map.size).to_be(0, 'map size should be 0 after entry deletion');

         const realloc = allocator.allocate(16);
         expect(realloc).not.to_be(NULLPTR, 'allocator must remain functional after entry deletion and cleanup');
      });

      it('should iterate over entries correctly', () => {
         dyn_map.emplace(1).id = 1;
         dyn_map.emplace(2).id = 2;
         dyn_map.emplace(3).id = 3;

         const entries = [...dyn_map.entries()];
         expect(entries.length).to_be(3, 'iterator should yield all 3 struct entries');
         const retrieved_2 = entries.find(([k, v]) => k === 2);
         expect(retrieved_2).to_be_defined('middle entry should be found in iteration');
         expect(retrieved_2![1].id).to_be(2, 'iterator element struct data should be intact');
      });

      describe('deep equality and hashing', () => {
         let other_map: MockMapU32ToStruct;

         before_each(() => {
            other_map = new MockMapU32ToStruct(new ArrayBuffer(POINTER_SIZE), 0, allocator);
         });

         it('should be equal if all structs are deep equal', () => {
            dyn_map.set(1, create_source_view(1, 'A'));
            dyn_map.set(2, create_source_view(2, 'B'));

            other_map.set(1, create_source_view(1, 'A'));
            other_map.set(2, create_source_view(2, 'B'));

            expect(dyn_map.z_$equals(other_map)).to_be(true, 'maps with structurally identical struct values should be equal');
            expect(dyn_map.z_$hash()).to_be(other_map.z_$hash(), 'hashes for identical maps with struct values should match');
         });

         it('should not be equal if a struct value differs', () => {
            dyn_map.set(1, create_source_view(1, 'A'));
            other_map.set(1, create_source_view(1, 'B'));

            expect(dyn_map.z_$equals(other_map)).to_be(false, 'maps with different data in struct values should not be equal');
         });

         it('should hash using struct z_$hash methods', () => {
            dyn_map.set(1, create_source_view(1, 'A'));
            other_map.set(1, create_source_view(1, 'A'));

            expect(dyn_map.z_$hash()).to_be(other_map.z_$hash(), 'map hash calculation should rely on element struct z_$hash');
         });
      });
   });
}