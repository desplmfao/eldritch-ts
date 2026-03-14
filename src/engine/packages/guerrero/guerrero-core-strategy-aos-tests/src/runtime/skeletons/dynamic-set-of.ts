'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/skeletons/dynamic-set-of.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IAllocator, IView, Pointer, SchemaLayout, IHashable } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { LITTLE_ENDIAN, POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';
import { hash_djb2 } from '@eldritch-engine/utils/hash';

import { DynamicString } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/dynamic-string';
import { DynamicSetOf } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/set/dynamic-set-of';

class MockHashableStruct implements IView, IHashable {
   static readonly z_$schema: SchemaLayout = {
      class_name: MockHashableStruct.name,
      total_size: 8,
      alignment: 4,
      has_dynamic_data: true,
      properties: []
   };

   readonly z_$view: DataView;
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
      return this.z_$view.getUint32(this.z_$byte_offset, LITTLE_ENDIAN);
   }

   set id(v: number) {
      this.z_$view.setUint32(this.z_$byte_offset, v, LITTLE_ENDIAN);
   }

   get tag(): string {
      this.z_$tag_view.z_$byte_offset = this.z_$byte_offset + 4;

      return this.z_$tag_view.value;
   }

   set tag(v: string) {
      this.z_$tag_view.z_$byte_offset = this.z_$byte_offset + 4;

      this.z_$tag_view.value = v;
   }

   z_$copy_from(source: MockHashableStruct): void {
      this.id = source.id;
      this.tag = source.tag;
   }

   z_$hash(): number {
      let hash = 17;

      hash = (hash * 31 + (this.id ?? 0)) | 0;
      hash = (hash * 31 + hash_djb2(this.tag ?? '')) | 0;

      return hash;
   }

   z_$equals(other: MockHashableStruct): boolean {
      return this.id === other.id
         && this.tag === other.tag;
   }

   free(): void {
      this.z_$tag_view.free();
   }

   [Symbol.dispose](): void {
      this.free();
   }
}

export function make_test() {
   describe('runtime skeletons - DynamicSetOf', () => {
      let allocator: IAllocator;
      let dyn_set: DynamicSetOf<MockHashableStruct>;
      let temp_allocator: IAllocator;

      before_each(() => {
         allocator = new TlsfAllocator(new ArrayBuffer(16384));
         temp_allocator = new TlsfAllocator(new ArrayBuffer(16384));

         dyn_set = new DynamicSetOf(
            new ArrayBuffer(POINTER_SIZE),
            0,
            allocator,
            //
            undefined,
            undefined,
            //
            false,
            //
            MockHashableStruct
         );
      });

      const create_source_view = (id: number, tag: string): MockHashableStruct => {
         const source_buffer = new ArrayBuffer(MockHashableStruct.z_$schema.total_size);
         const view = new MockHashableStruct(source_buffer, 0, temp_allocator);

         view.id = id;
         view.tag = tag;

         return view;
      };

      it('should add a new struct by value', () => {
         const source = create_source_view(101, 'alpha');
         dyn_set.add(source);
         expect(dyn_set.size).to_be(1, 'size should be 1 after adding a unique struct');

         const retrieved = [...dyn_set.values()][0]!;
         expect(retrieved.id).to_be(101, 'primitive element id should be copied');
         expect(retrieved.tag).to_be('alpha', 'sub-dynamic string property should be deep copied');

         source.tag = 'beta';
         expect(retrieved.tag).to_be('alpha', 'persistence check: set element should be a deep copy independent of source');
      });

      it('should not add a duplicate struct based on value equality', () => {
         const source1 = create_source_view(101, 'alpha');
         const source2 = create_source_view(101, 'alpha');
         dyn_set.add(source1);
         dyn_set.add(source2);
         expect(dyn_set.size).to_be(1, 'set should filter duplicates based on z_$equals logic');
      });

      it('should use z_$equals for has() check', () => {
         const source1 = create_source_view(101, 'alpha');
         const identical_source = create_source_view(101, 'alpha');
         const different_source = create_source_view(102, 'beta');

         dyn_set.add(source1);
         expect(dyn_set.has(identical_source)).to_be(true, 'has() should return true for structurally identical values');
         expect(dyn_set.has(different_source)).to_be(false, 'has() should return false for different values');
      });

      it('should delete a struct and free its dynamic data', () => {
         const source = create_source_view(101, 'to be deleted');
         dyn_set.add(source);
         expect(dyn_set.size).to_be(1, 'sanity check: size before delete');

         const was_deleted = dyn_set.delete(source);
         expect(was_deleted).to_be(true, 'delete operation on existing value should return true');
         expect(dyn_set.size).to_be(0, 'size should be 0 after deletion');
         expect(dyn_set.has(source)).to_be(false, 'exclusion check after successful delete');
      });

      it('should be iterable', () => {
         dyn_set.add(create_source_view(1, 'a'));
         dyn_set.add(create_source_view(2, 'b'));
         const values = [...dyn_set];
         expect(values.length).to_be(2, 'iterator should yield correct number of elements');
         expect(values.some(v => v.id === 1)).to_be(true, 'iterator should yield id 1');
         expect(values.some(v => v.id === 2)).to_be(true, 'iterator should yield id 2');
      });

      it('should clear all items and free their dynamic data', () => {
         dyn_set.add(create_source_view(1, 'a'));
         dyn_set.add(create_source_view(2, 'b'));
         dyn_set.clear();
         expect(dyn_set.size).to_be(0, 'size should be 0 after clear()');
         expect([...dyn_set].length).to_be(0, 'iterator should be empty after clear()');
      });

      describe('deep equality and hashing', () => {
         let other_set: DynamicSetOf<MockHashableStruct>;

         before_each(() => {
            other_set = new DynamicSetOf(
               new ArrayBuffer(POINTER_SIZE),
               0,
               allocator,
               //
               undefined,
               undefined,
               //
               false,
               //
               MockHashableStruct
            );
         });

         it('should be equal if contents are deep equal', () => {
            dyn_set.add(create_source_view(1, 'A'));
            dyn_set.add(create_source_view(2, 'B'));

            other_set.add(create_source_view(1, 'A'));
            other_set.add(create_source_view(2, 'B'));

            expect(dyn_set.z_$equals(other_set)).to_be(true, 'sets with same structs should be equal');
            expect(dyn_set.z_$hash()).to_be(other_set.z_$hash(), 'hashes for identical struct sets should match');
         });

         it('hashing should be order independent', () => {
            dyn_set.add(create_source_view(1, 'A'));
            dyn_set.add(create_source_view(2, 'B'));

            other_set.add(create_source_view(2, 'B'));
            other_set.add(create_source_view(1, 'A'));

            expect(dyn_set.z_$equals(other_set)).to_be(true, 'struct sets should be equal regardless of insertion order');
            expect(dyn_set.z_$hash()).to_be(other_set.z_$hash(), 'hashes should be identical regardless of insertion order');
         });

         it('should not be equal if a struct value differs', () => {
            dyn_set.add(create_source_view(1, 'A'));
            other_set.add(create_source_view(1, 'B'));

            expect(dyn_set.z_$equals(other_set)).to_be(false, 'sets with different struct members should not be equal');
         });
      });
   });
}