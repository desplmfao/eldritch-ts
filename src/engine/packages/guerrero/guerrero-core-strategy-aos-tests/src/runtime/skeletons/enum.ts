'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/skeletons/enum.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IAllocator, IView, Pointer, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { LITTLE_ENDIAN } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

enum PlayerState {
   Idle,
   Walking,
   Running = 10,
   Jumping,
}

enum ItemID {
   None = 0,
   Sword = 200,
   Shield = 500,
}

export class MockComponentWithEnums implements IView {
   static readonly z_$schema: SchemaLayout = {
      class_name: MockComponentWithEnums.name,
      total_size: 4,
      alignment: 2,
      has_dynamic_data: false,
      properties: [
         {
            property_key: 'state',
            type: 'PlayerState',
            order: 0,
            offset: 0,
            size: 1,
            alignment: 1,
            start_line: 0,
            start_column: 0,
            start_offset: 0,
            end_line: 0,
            end_column: 0,
            end_offset: 0,
            binary_info: {
               size: 1,
               alignment: 1,
               is_enum: true,
            },
            enum_base_type: 'u8',
            enum_members: [
               {
                  name: 'Idle',
                  value: 0
               },
               {
                  name: 'Walking',
                  value: 1
               },
               {
                  name: 'Running',
                  value: 10
               },
               {
                  name: 'Jumping',
                  value: 11
               },
            ]
         },
         {
            property_key: 'item',
            type: 'ItemID',
            order: 1,
            offset: 2,
            size: 2,
            alignment: 2,
            start_line: 0,
            start_column: 0,
            start_offset: 0,
            end_line: 0,
            end_column: 0,
            end_offset: 0,
            binary_info: {
               size: 2,
               alignment: 2,
               is_enum: true,
            },
            enum_base_type: 'u16',
            enum_members: [
               {
                  name: 'None',
                  value: 0
               },
               {
                  name: 'Sword',
                  value: 200
               },
               {
                  name: 'Shield',
                  value: 500
               },
            ],
         },
      ],
   };

   static readonly $valid_state_values = new Set([0, 1, 10, 11]);
   static readonly $valid_item_id_values = new Set([0, 200, 500]);

   readonly z_$view: DataView;
   readonly z_$buffer: ArrayBufferLike;
   readonly z_$byte_offset: Pointer;
   readonly z_$allocator?: IAllocator;

   constructor(
      buffer: ArrayBufferLike,
      byte_offset: Pointer,
      allocator?: IAllocator
   ) {
      this.z_$buffer = buffer;
      this.z_$byte_offset = byte_offset;
      this.z_$allocator = allocator;
      this.z_$view = new DataView(buffer);
   }

   get state(): PlayerState {
      const prop_schema = MockComponentWithEnums.z_$schema.properties[0]!;

      return this.z_$view.getUint8(this.z_$byte_offset + prop_schema.offset) as PlayerState;
   }

   set state(value: PlayerState) {
      /// #if IS_SAFETY_ENABLED
      if (!MockComponentWithEnums.$valid_state_values.has(value)) {
         throw new RangeError(`invalid value for enum 'PlayerState'. received '${value}'`);
      }
      /// #endif

      const prop_schema = MockComponentWithEnums.z_$schema.properties[0]!;
      this.z_$view.setUint8(this.z_$byte_offset + prop_schema.offset, value);
   }

   get item(): ItemID {
      const prop_schema = MockComponentWithEnums.z_$schema.properties[1]!;

      return this.z_$view.getUint16(this.z_$byte_offset + prop_schema.offset, LITTLE_ENDIAN) as ItemID;
   }

   set item(value: ItemID) {
      /// #if IS_SAFETY_ENABLED
      if (!MockComponentWithEnums.$valid_item_id_values.has(value)) {
         throw new RangeError(`invalid value for enum 'ItemID'. received '${value}'`);
      }
      /// #endif

      const prop_schema = MockComponentWithEnums.z_$schema.properties[1]!;
      this.z_$view.setUint16(this.z_$byte_offset + prop_schema.offset, value, LITTLE_ENDIAN);
   }
}

export function make_test() {
   describe('runtime skeletons - enum properties', () => {
      let allocator: IAllocator;
      let component_buffer: ArrayBuffer;
      let component: MockComponentWithEnums;

      before_each(() => {
         const pool_buffer = new ArrayBuffer(16384);

         allocator = new TlsfAllocator(pool_buffer);
         component_buffer = new ArrayBuffer(MockComponentWithEnums.z_$schema.total_size);
         component = new MockComponentWithEnums(component_buffer, 0, allocator);
      });

      it('should set and get a default (u8) enum value', () => {
         component.state = PlayerState.Walking;
         expect(component.state).to_be(PlayerState.Walking, 'retrieved enum value should match assigned member');

         component.state = PlayerState.Running;
         expect(component.state).to_be(PlayerState.Running, 'explicit enum member value assignment check');
         expect(component.state).to_be(10, 'underlying u8 storage should match explicit enum integer value');
      });

      it('should set and get a u16 enum value', () => {
         component.item = ItemID.Sword;
         expect(component.item).to_be(ItemID.Sword, 'u16 enum retrieval check');
         expect(component.item).to_be(200, 'underlying u16 storage should match large enum value');

         component.item = ItemID.Shield;
         expect(component.item).to_be(ItemID.Shield, 'u16 enum update check');
         expect(component.item).to_be(500, 'updated u16 integer storage check');
      });

      /// #if IS_SAFETY_ENABLED
      it('should throw an error when setting an invalid enum value', () => {
         expect(() => component.state = 99 as PlayerState).to_throw(/invalid value for enum 'PlayerState'/, 'safety build should prevent assigning out-of-range u8 enum values');
         expect(() => component.item = 123 as ItemID).to_throw(/invalid value for enum 'ItemID'/, 'safety build should prevent assigning out-of-range u16 enum values');
      });
      /// #endif

      it('should not throw for valid enum values', () => {
         expect(() => component.state = PlayerState.Jumping).not.to_throw('should accept automatic enum increment values');
         expect(component.state).to_be(11, 'auto-incremented enum value integrity check');

         expect(() => component.item = ItemID.None).not.to_throw('should accept explicit zero value member');
         expect(component.item).to_be(0, 'explicit zero member integrity check');
      });
   });
}