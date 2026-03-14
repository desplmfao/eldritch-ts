'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/skeletons/abstract_type.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IAllocator, IView, Pointer, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { LITTLE_ENDIAN, NULLPTR } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

abstract class Shape implements IView {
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

   abstract get area(): number;
   abstract z_$copy_from(source: Shape): void;
}

export class Box extends Shape {
   static readonly z_$schema: SchemaLayout = {
      class_ctor: Box,
      total_size: 4, // 1x f32
      alignment: 4,
      has_dynamic_data: false,
      properties: [
         {
            property_key: 'width',
            type: 'f32',
            order: 0,
            offset: 0,
            size: 4,
            alignment: 4,
            start_line: 0,
            start_column: 0,
            start_offset: 0,
            end_line: 0,
            end_column: 0,
            end_offset: 0,
            binary_info: {
               size: 4,
               alignment: 4
            }
         }
      ]
   };

   get width(): number {
      return this.z_$view.getFloat32(this.z_$byte_offset, LITTLE_ENDIAN);
   }

   set width(v: number) {
      this.z_$view.setFloat32(this.z_$byte_offset, v, LITTLE_ENDIAN);
   }

   override get area(): number {
      const w = this.width;

      return w * w;
   }

   override z_$copy_from(source: Box) {
      this.width = source.width;
   }
}

export class Sphere extends Shape {
   static readonly z_$schema: SchemaLayout = {
      class_name: 'Sphere',
      total_size: 8, // 2x f32 (radius + padding)
      alignment: 4,
      has_dynamic_data: false,
      properties: [
         {
            property_key: 'radius',
            type: 'f32',
            order: 0,
            offset: 0,
            size: 4,
            alignment: 4,
            start_line: 0,
            start_column: 0,
            start_offset: 0,
            end_line: 0,
            end_column: 0,
            end_offset: 0,
            binary_info: {
               size: 4,
               alignment: 4
            }
         },
         {
            property_key: 'padding',
            type: 'f32',
            order: 1,
            offset: 4,
            size: 4,
            alignment: 4,
            start_line: 0,
            start_column: 0,
            start_offset: 0,
            end_line: 0,
            end_column: 0,
            end_offset: 0,
            read_only: true,
            binary_info: {
               size: 4,
               alignment: 4
            }
         }
      ]
   };

   get radius(): number {
      return this.z_$view.getFloat32(this.z_$byte_offset, LITTLE_ENDIAN);
   }

   set radius(v: number) {
      this.z_$view.setFloat32(this.z_$byte_offset, v, LITTLE_ENDIAN);
   }

   get padding(): number {
      return this.z_$view.getFloat32(this.z_$byte_offset + 4, LITTLE_ENDIAN);
   }

   override get area(): number {
      const r = this.radius;

      return Math.PI * r * r;
   }

   override z_$copy_from(source: Sphere) {
      this.radius = source.radius;
   }
}

const ABSTRACT_Shape = [
   null,
   Box,
   Sphere
];

export class PhysicsBody implements IView {
   static readonly z_$schema: SchemaLayout = {
      class_ctor: PhysicsBody,
      total_size: 4,
      alignment: 4,
      has_dynamic_data: true,
      properties: [
         {
            property_key: 'collider',
            type: 'Shape',
            order: 0,
            offset: 0,
            size: 4,
            alignment: 4,
            start_line: 0,
            start_column: 0,
            start_offset: 0,
            end_line: 0,
            end_column: 0,
            end_offset: 0,
            binary_info: {
               size: 4,
               alignment: 4,
               is_ptr: true,
               is_dynamic: true,
               has_dynamic_data: true,
               is_abstract_type: true
            },
         }
      ]
   };

   readonly z_$view: DataView;
   readonly z_$buffer: ArrayBufferLike;
   readonly z_$byte_offset: Pointer;
   readonly z_$allocator: IAllocator;

   z_$collider_view?: Shape;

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

   get collider(): Shape | undefined {
      const ptr = this.z_$view.getUint32(this.z_$byte_offset, LITTLE_ENDIAN);

      if (ptr === NULLPTR) {
         return;
      }

      const type_id = new DataView(this.z_$allocator.buffer).getUint16(ptr, LITTLE_ENDIAN);

      const ViewCtor = ABSTRACT_Shape[type_id];

      if (!ViewCtor) {
         throw new Error(`unknown type id ${type_id} for an abstract Shape`);
      }

      if (this.z_$collider_view instanceof ViewCtor) {
         this.z_$collider_view.z_$byte_offset = ptr + 2;

         return this.z_$collider_view;
      }

      this.z_$collider_view = new ViewCtor(this.z_$allocator.buffer, ptr + 2, this.z_$allocator);

      return this.z_$collider_view;
   }

   set collider(value: Shape | undefined) {
      const old_ptr = this.z_$view.getUint32(this.z_$byte_offset, LITTLE_ENDIAN);

      if (old_ptr !== NULLPTR) {
         this.z_$allocator.free(old_ptr);
         this.z_$view.setUint32(this.z_$byte_offset, NULLPTR, LITTLE_ENDIAN);
      }

      if (!value) {
         this.z_$collider_view = undefined;

         return;
      }

      const type_id = ABSTRACT_Shape.indexOf(value.constructor as typeof Sphere);

      if (type_id === -1) {
         throw new Error(`class ${value.constructor.name} is not a registered subclass of an abstract Shape`);
      }

      const payload_size = (value.constructor as typeof Sphere).z_$schema.total_size;
      const header_size = 2;
      const total_size = header_size + payload_size;

      const new_ptr = this.z_$allocator.allocate(total_size);
      const heap_view = new DataView(this.z_$allocator.buffer);
      heap_view.setUint16(new_ptr, type_id, LITTLE_ENDIAN);

      const ViewCtor = value.constructor as typeof Sphere;
      const temp_view = new ViewCtor(this.z_$allocator.buffer, new_ptr + header_size, this.z_$allocator);

      temp_view.z_$copy_from(value as Sphere);
      this.z_$view.setUint32(this.z_$byte_offset, new_ptr, LITTLE_ENDIAN);
   }
}

export function make_test() {
   describe('abstract types runtime skeleton', () => {
      let allocator: IAllocator;
      let body: PhysicsBody;
      let temp_allocator: IAllocator;

      before_each(() => {
         const buffer = new ArrayBuffer(1024 * 16);
         allocator = new TlsfAllocator(buffer);

         const ptr = allocator.allocate(PhysicsBody.z_$schema.total_size);
         body = new PhysicsBody(buffer, ptr, allocator);

         temp_allocator = new TlsfAllocator(new ArrayBuffer(16384));
      });

      it('should default to undefined', () => {
         expect(body.collider).to_be_undefined('polymorphic property should be undefined by default');
      });

      it('should accept a Box (concrete type a)', () => {
         const box = new Box(temp_allocator.buffer, 0, temp_allocator);
         box.width = 10.5;

         body.collider = box;

         const retrieved = body.collider;
         expect(retrieved).to_be_instance_of(Box, 'retrieved abstract property should be reconstructed as concrete Box');

         if (retrieved instanceof Box) {
            expect(retrieved.width).to_be_close_to(10.5, 2, 'member value of concrete Box should be preserved through heap storage');
            expect(retrieved.area).to_be_close_to(10.5 * 10.5, 2, 'methods on concrete view should be functional after restoration');
         }

         const ptr = new DataView(allocator.buffer).getUint32(body.z_$byte_offset, LITTLE_ENDIAN);
         const type_id = new DataView(allocator.buffer).getUint16(ptr, LITTLE_ENDIAN);
         expect(type_id).to_be(1, 'concrete type id should be stored in the heap allocation header');
      });

      it('should accept a Sphere (concrete type b)', () => {
         const sphere = new Sphere(temp_allocator.buffer, 0, temp_allocator);
         sphere.radius = 5.0;

         body.collider = sphere;

         const retrieved = body.collider;
         expect(retrieved).to_be_instance_of(Sphere, 'retrieved abstract property should be reconstructed as concrete Sphere');

         if (retrieved instanceof Sphere) {
            expect(retrieved.radius).to_be_close_to(5.0, 2, 'member value of concrete Sphere should be preserved');
            expect(retrieved.area).to_be_close_to(Math.PI * 25, 2, 'Sphere-specific logic should be functional after restoration');
         }

         const ptr = new DataView(allocator.buffer).getUint32(body.z_$byte_offset, LITTLE_ENDIAN);
         const type_id = new DataView(allocator.buffer).getUint16(ptr, LITTLE_ENDIAN);
         expect(type_id).to_be(2, 'type id for Sphere should be correctly stored');
      });

      it('should handle swapping types correctly (freeing old, allocating new)', () => {
         const box = new Box(temp_allocator.buffer, 0, temp_allocator);
         box.width = 2;
         body.collider = box;

         const ptr1 = new DataView(allocator.buffer).getUint32(body.z_$byte_offset, LITTLE_ENDIAN);
         /// #if IS_SAFETY_ENABLED
         expect(allocator.is_valid_memory_range(ptr1, 6)).to_be(true, 'first concrete allocation should be active');
         /// #endif

         const sphere = new Sphere(temp_allocator.buffer, 16, temp_allocator);
         sphere.radius = 3;
         body.collider = sphere;

         const ptr2 = new DataView(allocator.buffer).getUint32(body.z_$byte_offset, LITTLE_ENDIAN);

         /// #if IS_SAFETY_ENABLED
         if (ptr1 !== ptr2) {
            expect(allocator.is_valid_memory_range(ptr1, 1)).to_be(false, 'heap memory for former concrete type should be freed');
         }

         expect(allocator.is_valid_memory_range(ptr2, 10)).to_be(true, 'heap memory for new concrete type should be active');
         /// #endif

         expect(body.collider).to_be_instance_of(Sphere, 'retrieved value should reflect the type swap');
         expect((body.collider as Sphere).radius).to_be(3, 'data integrity of newly assigned type');
      });

      it('should handle setting to undefined (clearing)', () => {
         const box = new Box(temp_allocator.buffer, 0, temp_allocator);
         body.collider = box;

         const ptr = new DataView(allocator.buffer).getUint32(body.z_$byte_offset, LITTLE_ENDIAN);
         expect(ptr).not.to_be(NULLPTR, 'sanity check: pointer should be set after assignment');

         body.collider = undefined;

         const new_ptr = new DataView(allocator.buffer).getUint32(body.z_$byte_offset, LITTLE_ENDIAN);
         expect(new_ptr).to_be(NULLPTR, 'pointer should be nullified in parent structure after unsetting');
         /// #if IS_SAFETY_ENABLED
         expect(allocator.is_valid_memory_range(ptr, 1)).to_be(false, 'heap memory should be freed after unsetting property');
         /// #endif
      });

      it('should update cached view instance when setting to same type (optimization check)', () => {
         const box1 = new Box(temp_allocator.buffer, 0, temp_allocator);
         box1.width = 5;
         body.collider = box1;

         const view1 = body.collider!;

         const box2 = new Box(temp_allocator.buffer, 16, temp_allocator);
         box2.width = 10;
         body.collider = box2;

         const view2 = body.collider!;

         expect(view1).to_be(view2, 'polymorphic view instances of same concrete type should be reused');
         expect((view1 as Box).width).to_be(10, 'reused view should point to newly assigned heap data');
      });
   });
}