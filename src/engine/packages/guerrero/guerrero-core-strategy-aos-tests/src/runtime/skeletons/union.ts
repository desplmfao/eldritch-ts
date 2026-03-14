'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/skeletons/union.ts
 */

import { describe, it, expect, before_each, spy_on } from '@eldritch-engine/test/index';

import type { IAllocator, IView, Pointer, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';
import type { str, u32, t } from '@eldritch-engine/type-utils/guerrero/markers';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { LITTLE_ENDIAN } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { align_offset } from '@eldritch-engine/guerrero-core/layout/calculator';

import { DynamicString } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/dynamic-string';

export class MockStructA implements IView {
   static readonly z_$schema: SchemaLayout = {
      class_name: MockStructA.name,
      total_size: 4,
      alignment: 4,
      has_dynamic_data: false,
      properties: [],
   };

   readonly z_$view: DataView;
   readonly z_$buffer: ArrayBufferLike;
   z_$byte_offset: Pointer;
   readonly z_$allocator: IAllocator;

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

   get id(): t<u32> {
      return this.z_$view.getUint32(this.z_$byte_offset, LITTLE_ENDIAN);
   }

   set id(v: t<u32>) {
      this.z_$view.setUint32(this.z_$byte_offset, v, LITTLE_ENDIAN);
   }

   z_$copy_from(source: MockStructA): void {
      this.id = source.id;
   }
}

export class MockStructB implements IView {
   static readonly z_$schema: SchemaLayout = {
      class_name: MockStructB.name,
      total_size: 4,
      alignment: 4,
      has_dynamic_data: true,
      properties: [],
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

   get name(): t<str> {
      this.z_$name_view.z_$byte_offset = this.z_$byte_offset;

      return this.z_$name_view.value;
   }

   set name(v: t<str>) {
      this.z_$name_view.z_$byte_offset = this.z_$byte_offset;

      this.z_$name_view.value = v;
   }

   free(): void {
      this.z_$name_view.free();
   }

   z_$copy_from(source: MockStructB): void {
      this.name = source.name;
   }
}

export class MockComponentWithUnion implements IView {
   static readonly z_$schema: SchemaLayout = {
      class_name: MockComponentWithUnion.name,
      total_size: 8,
      alignment: 4,
      has_dynamic_data: true,
      properties: [
         {
            property_key: 'data',
            type: 'u32 | MockStructA | MockStructB | null',
            order: 0,
            offset: 0,
            size: 8,
            alignment: 4,
            start_line: 0,
            start_column: 0,
            start_offset: 0,
            end_line: 0,
            end_column: 0,
            end_offset: 0,
            binary_info: {
               size: 8,
               alignment: 4,
               is_union: true,
               is_optional: true,
               has_dynamic_data: true,
               variants: [
                  {
                     type_string: 'u32',
                     tag: 1,
                     binary_info: {
                        size: 4,
                        alignment: 4,
                        has_dynamic_data: false
                     },
                  },
                  {
                     type_string: 'MockStructA',
                     tag: 2,
                     // @ts-expect-error
                     binary_info: MockStructA.z_$schema,
                  },
                  {
                     type_string: 'MockStructB',
                     tag: 3,
                     // @ts-expect-error
                     binary_info: MockStructB.z_$schema,
                  },
               ],
            },
         },
      ],
   };

   readonly z_$view: DataView;
   readonly z_$buffer: ArrayBufferLike;
   readonly z_$byte_offset: Pointer;
   readonly z_$allocator: IAllocator;

   z_$data_view_MockStructA: MockStructA;
   z_$data_view_MockStructB: MockStructB;

   constructor(
      buffer: ArrayBufferLike,
      byte_offset: Pointer,
      allocator: IAllocator
   ) {
      this.z_$buffer = buffer;
      this.z_$byte_offset = byte_offset;
      this.z_$allocator = allocator;
      this.z_$view = new DataView(buffer);

      this.z_$data_view_MockStructA = new MockStructA(
         this.z_$buffer,
         0,
         this.z_$allocator
      );

      this.z_$data_view_MockStructB = new MockStructB(
         this.z_$buffer,
         0,
         this.z_$allocator
      );
   }

   get data(): t<u32 | null> | MockStructA | MockStructB {
      const prop_schema = MockComponentWithUnion.z_$schema.properties[0]!;

      const tag = this.z_$view.getUint8(this.z_$byte_offset + prop_schema.offset);
      const data_offset = align_offset(this.z_$byte_offset + prop_schema.offset + 1, prop_schema.alignment);

      switch (tag) {
         case 1: {
            return this.z_$view.getUint32(data_offset, LITTLE_ENDIAN);
         }

         case 2: {
            this.z_$data_view_MockStructA.z_$byte_offset = data_offset;

            return this.z_$data_view_MockStructA;
         }

         case 3: {
            this.z_$data_view_MockStructB.z_$byte_offset = data_offset;

            return this.z_$data_view_MockStructB;
         }

         default: {
            return null;
         }
      }
   }

   set data(value: t<u32 | null | undefined> | MockStructA | MockStructB) {
      const prop_schema = MockComponentWithUnion.z_$schema.properties[0]!;
      const tag_offset = this.z_$byte_offset + prop_schema.offset;
      const data_offset = align_offset(tag_offset + 1, prop_schema.alignment);
      const data_size = prop_schema.size - (data_offset - tag_offset);

      const current_tag = this.z_$view.getUint8(tag_offset);

      const free_and_clear_current = () => {
         if (current_tag === 3) {
            this.z_$data_view_MockStructB.z_$byte_offset = data_offset;
            this.z_$data_view_MockStructB.free();
         }

         new Uint8Array(this.z_$buffer, data_offset, data_size).fill(0);
      };

      if (value == null) {
         if (current_tag !== 0) {
            free_and_clear_current();
            this.z_$view.setUint8(tag_offset, 0);
         }
         return;
      }

      let new_tag = 0;

      if (typeof value === 'number') {
         new_tag = 1;

         if (current_tag !== new_tag) {
            free_and_clear_current();

            this.z_$view.setUint8(tag_offset, new_tag);
         }

         this.z_$view.setUint32(data_offset, value, LITTLE_ENDIAN);
      } else if (value instanceof MockStructA) {
         new_tag = 2;

         if (current_tag !== new_tag) {
            free_and_clear_current();

            this.z_$view.setUint8(tag_offset, new_tag);
         }

         this.z_$data_view_MockStructA.z_$byte_offset = data_offset;
         this.z_$data_view_MockStructA.z_$copy_from(value);
      } else if (value instanceof MockStructB) {
         new_tag = 3;

         if (current_tag !== new_tag) {
            free_and_clear_current();

            this.z_$view.setUint8(tag_offset, new_tag);
         }

         this.z_$data_view_MockStructB.z_$byte_offset = data_offset;
         this.z_$data_view_MockStructB.z_$copy_from(value);
      }
   }
}

export function make_test() {
   describe('runtime skeletons - union properties', () => {
      let allocator: IAllocator;
      let component_buffer: ArrayBuffer;
      let component: MockComponentWithUnion;

      before_each(() => {
         const pool_buffer = new ArrayBuffer(1024 * 16);

         allocator = new TlsfAllocator(pool_buffer);
         component_buffer = new ArrayBuffer(MockComponentWithUnion.z_$schema.total_size);
         component = new MockComponentWithUnion(component_buffer, 0, allocator);
      });

      it('should handle setting and getting a primitive variant (u32)', () => {
         component.data = 12345;

         expect(typeof component.data).to_be('number', 'active variant should be of type number');
         expect(component.data).to_be(12345, 'primitive variant value should be preserved correctly');
      });

      it('should handle setting and getting a nested struct variant (MockStructA)', () => {
         const source_a = new MockStructA(new ArrayBuffer(4), 0, allocator);
         source_a.id = 99;

         component.data = source_a;
         const data = component.data;

         expect(data).to_be_instance_of(MockStructA, 'reconstructed variant should be instance of correct struct view');

         if (data instanceof MockStructA) {
            expect(data.id).to_be(99, 'struct member data should be preserved through union storage');

            source_a.id = 101;
            expect(data.id).to_be(99, 'persistence check: union variant should be a deep copy independent of assignment source');
         }
      });

      it('should handle setting and getting a null variant', () => {
         component.data = 123;
         expect(component.data).not.to_be_undefined('sanity check: value should be set initially');

         component.data = null;
         expect(component.data).to_be_undefined('union should return undefined/null after being explicitly cleared');
      });

      it('should handle a struct with dynamic data (MockStructB)', () => {
         const source_b = new MockStructB(new ArrayBuffer(4), 0, allocator);
         source_b.name = 'hello world';

         component.data = source_b;
         const data = component.data;

         expect(data).to_be_instance_of(MockStructB, 'dynamic struct variant should be correctly identified');

         if (data instanceof MockStructB) {
            expect(data.name).to_be('hello world', 'sub-dynamic data within union variant should be preserved');
            expect(data.z_$allocator).to_be(allocator, 'allocator reference must be maintained for dynamic variants');
         }
      });

      it('should correctly free dynamic data when switching variants', () => {
         const free_spy = spy_on(allocator, 'free');

         const source_b = new MockStructB(new ArrayBuffer(4), 0, allocator);
         source_b.name = 'dynamic data';
         component.data = source_b;

         const data_b = component.data as MockStructB;
         expect(data_b.name).to_be('dynamic data', 'sanity check: initial dynamic variant assignment');
         expect(free_spy).not.to_have_been_called('initial assignment to union should not trigger memory free');

         component.data = 42;
         expect(component.data).to_be(42, 'union should successfully swap to a primitive type');
         expect(free_spy).to_have_been_called_times(1, 'former dynamic variant heap memory must be freed when the union variant changes');

         component.data = null;
         expect(component.data).to_be_undefined('union should clear to null');
         expect(free_spy).to_have_been_called_times(1, 'swapping from primitive to null should not trigger extra heap free');

         const source_b2 = new MockStructB(new ArrayBuffer(4), 0, allocator);
         source_b2.name = 'new string';
         component.data = source_b2;
         expect(free_spy).to_have_been_called_times(1, 'assignment from null state should not trigger free');

         const source_a = new MockStructA(new ArrayBuffer(4), 0, allocator);
         source_a.id = 101;
         component.data = source_a;
         expect(free_spy).to_have_been_called_times(2, 'swapping from dynamic struct to static struct variant should trigger heap release');

         free_spy.mock_restore();
      });
   });
}