'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/tests/layout/calculator.test.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { MetadataClassExtracted, MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';
import { MockBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';

import { ALIGN_SIZE } from '@self/runtime/allocator/constants';
import { SchemaLayoutCalculator } from '@self/layout/calculator';
import { TypeResolver } from '@self/layout/resolver';

import { MockCodegenStrategy } from '@self/codegen/mock';

describe('SchemaLayoutCalculator', () => {
   let mock_registry: MockBuildTimeRegistry;
   let calculator: SchemaLayoutCalculator;
   let mock_strategy: MockCodegenStrategy;

   const create_class_metadata = (
      class_name: string,
      properties_array: {
         property_key: string,
         type: string,
         is_optional?: boolean,
         enum_base_type?: 'u8' | 'u16' | 'u32',
         bits?: number;
         is_guerrero_wrapped?: boolean;
      }[],
      validation?: 'strict' | 'loose'
   ): MetadataClassExtracted => {
      const properties: MetadataProperty[] = properties_array.map(
         (p, index) => ({
            property_key: p.property_key,
            type: p.type,
            is_optional: p.is_optional,
            enum_base_type: p.enum_base_type,
            bits: p.bits,
            order: index,
            start_line: 1,
            start_column: 0,
            start_offset: 0,
            end_line: 1,
            end_column: 0,
            end_offset: 0,
            is_guerrero_wrapped: p.is_guerrero_wrapped ?? true
         })
      );

      return {
         file_path: 'mock_file.ts',
         class_name,
         properties,
         is_reflectable: true,
         is_exported: false,
         definition_type: 'struct',
         start_line: 1,
         start_column: 0,
         start_offset: 0,
         end_line: 1,
         end_column: 0,
         end_offset: 0,
         class_body_start: { line: 1, column: 1 },
         class_body_start_offset: 0,
         class_body_end: { line: 1, column: 1 },
         class_body_end_offset: 0,
         members: new Map(),
         validation
      };
   };

   before_each(() => {
      mock_registry = new MockBuildTimeRegistry();
      mock_strategy = new MockCodegenStrategy();
      mock_strategy.registry = mock_registry;

      mock_registry.resolver = new TypeResolver(mock_registry, mock_strategy);
      mock_strategy.resolver = mock_registry.resolver;

      calculator = new SchemaLayoutCalculator(mock_registry, mock_registry.resolver);
   });

   it('should calculate layout for an empty struct', () => {
      const meta = create_class_metadata('EmptyStruct', []);

      const layout = calculator.calculate_schema_layout('EmptyStruct', meta);
      expect(layout.total_size).to_be(ALIGN_SIZE, 'empty struct should have minimum size of max_alignment');
      expect(layout.alignment).to_be(ALIGN_SIZE, 'empty struct should have default system alignment');
   });

   it('should skip un-wrapped custom types natively', () => {
      const meta = create_class_metadata(
         'HybridComponent',
         [
            { property_key: 'id', type: 'u32', is_guerrero_wrapped: true },
            { property_key: 'config', type: 'IConfig', is_guerrero_wrapped: false }
         ]
      );

      const layout = calculator.calculate_schema_layout('HybridComponent', meta);
      expect(layout.total_size).to_be(4, 'struct total size should only count the u32 property');
      expect(layout.properties.length).to_be(1, 'struct should only have 1 property in binary layout');
      expect(layout.properties[0]!.property_key).to_be('id', 'struct should only map the u32 property');
   });

   it('should handle alignment and padding correctly (optimized sorting)', () => {
      const meta = create_class_metadata(
         'PaddingStruct',
         [
            { property_key: 'a', type: 'u8' },
            { property_key: 'b', type: 'u32' },
            { property_key: 'c', type: 'u16' },
         ]
      );

      const layout = calculator.calculate_schema_layout('PaddingStruct', meta);
      expect(layout.alignment).to_be(4, 'max member alignment should be 4 (u32)');
      expect(layout.total_size).to_be(8, 'total size with optimized alignment sorting (4+2+1 -> 8)');
      expect(layout.properties.find(p => p.property_key === 'b')!.offset).to_be(0, 'prop "b" offset (align 4)');
      expect(layout.properties.find(p => p.property_key === 'c')!.offset).to_be(4, 'prop "c" offset (align 2)');
      expect(layout.properties.find(p => p.property_key === 'a')!.offset).to_be(6, 'prop "a" offset (align 1)');
   });

   it('should correctly pad for 8-byte alignment', () => {
      const meta = create_class_metadata(
         'AlignU64',
         [
            { property_key: 'tag', type: 'u8' },
            { property_key: 'value', type: 'u64' },
         ]
      );

      const layout = calculator.calculate_schema_layout('AlignU64', meta);
      expect(layout.alignment).to_be(8, 'struct alignment should be 8 (u64)');
      expect(layout.total_size).to_be(16, 'total size with padding (8 + 1 + 7 pad)');
      expect(layout.properties.find(p => p.property_key === 'value')!.offset).to_be(0, 'u64 offset');
      expect(layout.properties.find(p => p.property_key === 'tag')!.offset).to_be(8, 'u8 offset');
   });

   it('should calculate layout for a complex struct with mixed types', () => {
      const meta = create_class_metadata(
         'ComplexStruct',
         [
            { property_key: 'id', type: 'u32' },
            { property_key: 'flags', type: 'fixed_arr<u8, 2>' },
            { property_key: 'velocity', type: 'f64' },
            { property_key: 'enabled', type: 'bool' },
         ]
      );

      const layout = calculator.calculate_schema_layout('ComplexStruct', meta);
      expect(layout.alignment).to_be(8, 'alignment check (f64)');
      expect(layout.total_size).to_be(24, 'composite total size (8+4+2+2pad+4 -> 20 -> 24)');

      expect(layout.properties.find(p => p.property_key === 'velocity')!.offset).to_be(0, 'f64 offset');
      expect(layout.properties.find(p => p.property_key === 'id')!.offset).to_be(8, 'u32 offset');
      expect(layout.properties.find(p => p.property_key === 'flags')!.offset).to_be(12, 'fixed_arr<u8, 2> offset');
      expect(layout.properties.find(p => p.property_key === 'enabled')!.offset).to_be(16, 'bool offset (bitfield container)');
   });

   describe('bit-packing', () => {
      it('should pack bools and small integers into a u32 container', () => {
         const meta = create_class_metadata(
            'BitfieldStruct',
            [
               { property_key: 'a', type: 'bool' },
               { property_key: 'b', type: 'u8', bits: 3 },
               { property_key: 'c', type: 'bool' },
               { property_key: 'd', type: 'f32' },
               { property_key: 'e', type: 'bool' },
            ]
         );

         const layout = calculator.calculate_schema_layout('BitfieldStruct', meta);
         expect(layout.alignment).to_be(4, 'bitfield container alignment');
         expect(layout.total_size).to_be(8, 'total size: 4 (f32) + 4 (bits container)');

         expect(layout.properties.find(p => p.property_key === 'd')!.offset).to_be(0, 'f32 offset');
         expect(layout.properties.find(p => p.property_key === 'a')!.offset).to_be(4, 'prop "a" byte offset (start of pack)');
         expect(layout.properties.find(p => p.property_key === 'a')!.binary_info.bit_offset).to_be(0, 'prop "a" bit offset');
         expect(layout.properties.find(p => p.property_key === 'a')!.binary_info.bit_width).to_be(1, 'prop "a" bit width');
         expect(layout.properties.find(p => p.property_key === 'b')!.offset).to_be(4, 'prop "b" shares container');
         expect(layout.properties.find(p => p.property_key === 'b')!.binary_info.bit_offset).to_be(1, 'prop "b" bit offset');
         expect(layout.properties.find(p => p.property_key === 'b')!.binary_info.bit_width).to_be(3, 'prop "b" bit width');
         expect(layout.properties.find(p => p.property_key === 'e')!.offset).to_be(4, 'prop "e" shares container');
         expect(layout.properties.find(p => p.property_key === 'e')!.binary_info.bit_offset).to_be(5, 'prop "e" bit offset (1 + 3 + 1)');
      });

      it('should handle a bitfield that overflows a u32 container', () => {
         const meta = create_class_metadata(
            'OverflowBitfield',
            [
               { property_key: 'a', type: 'u16', bits: 16 },
               { property_key: 'b', type: 'u16', bits: 16 },
               { property_key: 'c', type: 'u16', bits: 1 },
            ]
         );

         const layout = calculator.calculate_schema_layout('OverflowBitfield', meta);
         expect(layout.total_size).to_be(8, 'total size for two u32 containers');

         expect(layout.properties[0]!.offset).to_be(0, 'prop "a" first container');
         expect(layout.properties[1]!.offset).to_be(0, 'prop "b" first container (fills it)');
         expect(layout.properties[2]!.offset).to_be(4, 'prop "c" forced new container');
      });
   });

   describe('fixed-size arrays', () => {
      it('should calculate layout for `[f32, 3]`', () => {
         const meta = create_class_metadata(
            'Vec3Struct',
            [
               { property_key: 'pos', type: '[f32, 3]' }
            ]
         );

         const layout = calculator.calculate_schema_layout('Vec3Struct', meta);
         expect(layout.total_size).to_be(12, 'total struct size');

         expect(layout.properties[0]!.size).to_be(12, 'array size (3 * 4)');
         expect(layout.properties[0]!.alignment).to_be(4, 'element alignment');
      });

      it('should calculate layout for `fixed_arr<u8, 5>`', () => {
         const meta = create_class_metadata(
            'ByteArrayStruct',
            [
               { property_key: 'data', type: 'fixed_arr<u8, 5>' }
            ]
         );

         const layout = calculator.calculate_schema_layout('ByteArrayStruct', meta);
         expect(layout.alignment).to_be(1, 'struct alignment matches element');
         expect(layout.total_size).to_be(5, 'total size');

         expect(layout.properties[0]!.size).to_be(5, 'byte array size');
         expect(layout.properties[0]!.alignment).to_be(1, 'element alignment');
      });
   });

   describe('tuples', () => {
      it('should calculate layout for a simple tuple `[u8, u32]`', () => {
         const meta = create_class_metadata(
            'TupleStruct',
            [
               { property_key: 'data', type: '[u8, u32]' }
            ]
         );

         const layout = calculator.calculate_schema_layout('TupleStruct', meta);
         expect(layout.total_size).to_be(8, 'total size');

         expect(layout.properties[0]!.size).to_be(8, 'tuple size (1 + 3 pad + 4)');
         expect(layout.properties[0]!.alignment).to_be(4, 'max element alignment in tuple');
      });

      it('should handle complex tuples affecting parent layout', () => {
         const meta = create_class_metadata('ComplexTupleStruct', [
            { property_key: 'a', type: 'u32' },
            { property_key: 'b', type: '[u8, i64]' },
            { property_key: 'c', type: 'u16' },
         ]);

         const layout = calculator.calculate_schema_layout('ComplexTupleStruct', meta);

         expect(layout.alignment).to_be(8, 'struct alignment promoted by tuple i64');
         expect(layout.total_size).to_be(24, 'total size (22 padded to 24)');

         expect(layout.properties.find(p => p.property_key === 'b')!.offset).to_be(0, 'tuple b offset (highest alignment)');
         expect(layout.properties.find(p => p.property_key === 'a')!.offset).to_be(16, 'u32 a offset');
         expect(layout.properties.find(p => p.property_key === 'c')!.offset).to_be(20, 'u16 c offset');
      });

      it('should propagate `has_dynamic_data` from within a tuple', () => {
         const meta = create_class_metadata(
            'DynamicTupleStruct',
            [
               { property_key: 'data', type: '[u32, str]' }
            ]
         );

         const layout = calculator.calculate_schema_layout('DynamicTupleStruct', meta);
         expect(layout.has_dynamic_data).to_be(true, 'should flag dynamic data due to string in tuple');

         expect(layout.properties[0]!.size).to_be(8, 'tuple size (u32 + str ptr)');
      });
   });

   describe('dynamic types', () => {
      it('should handle `str` type', () => {
         const meta = create_class_metadata(
            'StringStruct',
            [
               { property_key: 'name', type: 'str' }
            ]
         );

         const layout = calculator.calculate_schema_layout('StringStruct', meta);
         expect(layout.has_dynamic_data).to_be(true, 'string is dynamic');
         expect(layout.total_size).to_be(4, 'struct total size (pointer)');

         expect(layout.properties[0]!.size).to_be(4, 'string pointer size');
      });

      it('should handle `arr<T>` and `T[]` types', () => {
         const meta1 = create_class_metadata(
            'ArrStruct1',
            [
               { property_key: 'items', type: 'arr<u32>' }
            ]
         );

         const layout1 = calculator.calculate_schema_layout('ArrStruct1', meta1);
         expect(layout1.has_dynamic_data).to_be(true, 'arr<T> is dynamic');
         expect(layout1.properties[0]!.size).to_be(4, 'pointer size');

         const meta2 = create_class_metadata(
            'ArrStruct2',
            [
               { property_key: 'items', type: 'f64[]' }
            ]
         );

         const layout2 = calculator.calculate_schema_layout('ArrStruct2', meta2);
         expect(layout2.has_dynamic_data).to_be(true, 'T[] is dynamic');
         expect(layout2.properties[0]!.size).to_be(4, 'pointer size');
      });

      it('should handle `map<K,V>`, `set<T>`, and `sparseset`', () => {
         const meta = create_class_metadata(
            'CollectionStruct',
            [
               { property_key: 'my_map', type: 'map<u32, str>' },
               { property_key: 'my_set', type: 'set<f32>' },
               { property_key: 'my_sparseset', type: 'sparseset' },
            ]
         );

         const layout = calculator.calculate_schema_layout('CollectionStruct', meta);
         expect(layout.has_dynamic_data).to_be(true, 'collections are dynamic');
         expect(layout.total_size).to_be(12, '3 pointers total');

         expect(layout.properties[0]!.size).to_be(4, 'map pointer size');
         expect(layout.properties[1]!.size).to_be(4, 'set pointer size');
         expect(layout.properties[2]!.size).to_be(4, 'sparseset pointer size');
      });
   });

   describe('nested and optional types', () => {
      before_each(() => {
         const point_layout = {
            class_name: 'Point',
            total_size: 8,
            alignment: 4,
            properties: [],
            has_dynamic_data: false
         };

         mock_registry.add_layout('Point', point_layout);

         const dyn_layout = {
            class_name: 'DynamicPayload',
            total_size: 4,
            alignment: 4,
            properties: [],
            has_dynamic_data: true
         };

         mock_registry.add_layout('DynamicPayload', dyn_layout);
      });

      it('should handle nested structs', () => {
         const meta = create_class_metadata(
            'Line',
            [
               { property_key: 'start', type: 'Point' },
               { property_key: 'end', type: 'Point' },
            ]
         );

         const layout = calculator.calculate_schema_layout('Line', meta);
         expect(layout.total_size).to_be(16, 'line struct total size');

         expect(layout.properties[0]!.size).to_be(8, 'start point size');
         expect(layout.properties[0]!.alignment).to_be(4, 'start point alignment');
         expect(layout.properties[0]!.offset).to_be(0, 'start point offset');
         expect(layout.properties[1]!.offset).to_be(8, 'end point offset after start');
      });

      it('should handle fixed-size arrays of nested structs', () => {
         const meta = create_class_metadata(
            'Polygon',
            [
               { property_key: 'vertices', type: '[Point, 3]' },
               { property_key: 'color', type: 'u32' }
            ]
         );

         const layout = calculator.calculate_schema_layout('Polygon', meta);
         expect(layout.alignment).to_be(4, 'max alignment');
         expect(layout.total_size).to_be(28, 'total size (24 + 4)');

         expect(layout.properties.find(p => p.property_key === 'vertices')!.offset).to_be(0, 'array offset');
         expect(layout.properties.find(p => p.property_key === 'color')!.offset).to_be(24, 'u32 offset');
      });

      it('should propagate `has_dynamic_data` from nested structs', () => {
         const meta = create_class_metadata(
            'Container',
            [
               { property_key: 'payload', type: 'DynamicPayload' }
            ]
         );

         const layout = calculator.calculate_schema_layout('Container', meta);

         expect(layout.has_dynamic_data).to_be(true, 'should flag dynamic data from member struct');
      });

      it('should handle optional primitives via union layout', () => {
         const meta = create_class_metadata(
            'OptionalPrimitive',
            [
               { property_key: 'maybe_u32', type: 'u32', is_optional: true },
            ]
         );

         const layout = calculator.calculate_schema_layout('OptionalPrimitive', meta);
         expect(layout.total_size).to_be(8, 'total size');

         expect(layout.properties[0]!.binary_info.is_union).to_be(true, 'optional primitive handled as union');
         expect(layout.properties[0]!.binary_info.is_optional).to_be(true, 'optional flag check');
         expect(layout.properties[0]!.alignment).to_be(4, 'alignment promote check');
         expect(layout.properties[0]!.size).to_be(8, 'union size: 1 (tag) + 3 (pad) + 4 (u32)');
      });

      it('should handle optional dynamic types without adding a presence flag', () => {
         const meta = create_class_metadata(
            'OptionalDynamic',
            [
               { property_key: 'name', type: 'str', is_optional: true }
            ]
         );

         const layout = calculator.calculate_schema_layout('OptionalDynamic', meta);
         expect(layout.total_size).to_be(4, 'total size');

         expect(layout.properties[0]!.size).to_be(4, 'optional str still 4 bytes (null pointer = none)');
         expect(layout.properties[0]!.binary_info.is_ptr).to_be(true, 'is pointer');
         expect(layout.properties[0]!.binary_info.is_optional).to_be(true, 'optional flag');
      });

      it('should handle mix of fixed and dynamic properties and propagate has_dynamic_data (optimized)', () => {
         const meta = create_class_metadata(
            'Player',
            [
               { property_key: 'id', type: 'u64' },
               { property_key: 'name', type: 'str' },
               { property_key: 'position', type: 'fixed_arr<f32, 3>' },
               { property_key: 'inventory', type: 'u32[]' }
            ]
         );

         const layout = calculator.calculate_schema_layout('Player', meta);
         expect(layout.has_dynamic_data).to_be(true, 'has dynamic data overall');
         expect(layout.alignment).to_be(8, 'alignment 8 from u64');
         expect(layout.total_size).to_be(32, 'total size (28 padded to 32)');

         expect(layout.properties.find(p => p.property_key === 'id')!.offset).to_be(0, 'u64 id offset');
         expect(layout.properties.find(p => p.property_key === 'position')!.offset).to_be(8, 'fixed arr position offset');
         expect(layout.properties.find(p => p.property_key === 'name')!.offset).to_be(20, 'str name offset');
         expect(layout.properties.find(p => p.property_key === 'inventory')!.offset).to_be(24, 'dyn arr inventory offset');
      });
   });

   describe('unions', () => {
      before_each(() => {
         const struct_a_layout = {
            class_name: 'StructA',
            total_size: 8,
            alignment: 4,
            properties: [],
            has_dynamic_data: false
         };

         mock_registry.add_layout('StructA', struct_a_layout);

         const struct_b_layout = {
            class_name: 'StructB',
            total_size: 16,
            alignment: 8,
            properties: [],
            has_dynamic_data: true
         };

         mock_registry.add_layout('StructB', struct_b_layout);
      });

      it('should calculate layout for a union of primitives', () => {
         const meta = create_class_metadata(
            'UnionPrimitives',
            [
               { property_key: 'value', type: 'u8 | u32' }
            ]
         );

         const layout = calculator.calculate_schema_layout('UnionPrimitives', meta);
         expect(layout.has_dynamic_data).to_be(false, 'no dynamic data in union check');
         expect(layout.total_size).to_be(8, 'total size');

         expect(layout.properties[0]!.binary_info.is_union).to_be(true, 'union flag check');
         expect(layout.properties[0]!.alignment).to_be(4, 'max variant alignment check');
         expect(layout.properties[0]!.size).to_be(8, 'union size check (1 tag + 3 pad + 4 u32)');
      });

      it('should calculate layout for a union of structs', () => {
         const meta = create_class_metadata(
            'UnionStructs',
            [
               {
                  property_key: 'data',
                  type: 'StructA | StructB'
               }
            ]
         );

         const layout = calculator.calculate_schema_layout('UnionStructs', meta);
         expect(layout.has_dynamic_data).to_be(true, 'dynamic flag propagation from StructB');
         expect(layout.total_size).to_be(24, 'total size');

         expect(layout.properties[0]!.binary_info.is_union).to_be(true, 'union flag');
         expect(layout.properties[0]!.alignment).to_be(8, 'max variant alignment (from StructB)');
         expect(layout.properties[0]!.size).to_be(24, 'union size (1 tag + 7 pad + 16 data)');
      });

      it('should handle optional unions (union with null)', () => {
         const meta = create_class_metadata(
            'OptionalUnion',
            [
               { property_key: 'data', type: 'StructA | undefined' }
            ]
         );

         const layout = calculator.calculate_schema_layout('OptionalUnion', meta);

         expect(layout.properties[0]!.binary_info.is_union).to_be(true, 'union flag');
         expect(layout.properties[0]!.binary_info.is_optional).to_be(true, 'optional flag');
         expect(layout.properties[0]!.alignment).to_be(4, 'alignment check');
         expect(layout.properties[0]!.size).to_be(12, 'union size (1 tag + 3 pad + 8 data)');
         expect(layout.properties[0]!.variants?.length).to_be(1, 'variant count (null excluded)');
      });

      it('should handle union with dynamic types', () => {
         const meta = create_class_metadata(
            'UnionWithDynamic',
            [
               { property_key: 'value', type: 'str | u32' }
            ]
         );

         const layout = calculator.calculate_schema_layout('UnionWithDynamic', meta);
         expect(layout.has_dynamic_data).to_be(true, 'dynamic flag propagation from str');
         expect(layout.total_size).to_be(8, 'total size');

         expect(layout.properties[0]!.binary_info.is_union).to_be(true, 'union flag');
         expect(layout.properties[0]!.alignment).to_be(4, 'max alignment (ptr=4, u32=4)');
         expect(layout.properties[0]!.size).to_be(8, 'union size (1 tag + 3 pad + 4 payload)');
      });
   });

   describe('enums', () => {
      before_each(() => {
         const state_enum_meta: MetadataClassExtracted = {
            class_name: 'PlayerState',
            definition_type: 'enum',
            is_reflectable: false,
            is_exported: false,
            file_path: 'mock_file.ts',
            start_line: 1,
            start_column: 0,
            start_offset: 0,
            end_line: 1,
            end_column: 0,
            end_offset: 0,
            properties: [],
            enum_members: [
               { name: 'Idle', value: 0 },
               { name: 'Walking', value: 1 },
               { name: 'Running', value: 2 },
            ],
            class_body_start: { line: 1, column: 1 },
            class_body_start_offset: 0,
            class_body_end: { line: 1, column: 1 },
            class_body_end_offset: 0,
            members: new Map()
         };

         mock_registry.metadata.set('mock_file.ts', new Map([['PlayerState', state_enum_meta]]));

         const large_enum_meta: MetadataClassExtracted = {
            ...state_enum_meta,
            class_name: 'LargeEnum',
            enum_members: [
               { name: 'A', value: 0 },
               { name: 'B', value: 300 },
            ],
         };

         mock_registry.metadata.get('mock_file.ts')!.set('LargeEnum', large_enum_meta);
      });

      it('should calculate layout for an enum property with default base type (u8)', () => {
         const meta = create_class_metadata(
            'Player',
            [
               { property_key: 'state', type: 'PlayerState' }
            ]
         );

         const layout = calculator.calculate_schema_layout('Player', meta);
         expect(layout.total_size).to_be(1, 'total struct size');

         expect(layout.properties[0]!.size).to_be(1, 'enum size (u8)');
         expect(layout.properties[0]!.alignment).to_be(1, 'enum alignment (u8)');
         expect(layout.properties[0]!.binary_info.is_enum).to_be(true, 'enum flag');
      });

      it('should calculate layout for an enum with a specified base type (u16)', () => {
         const meta = create_class_metadata(
            'Item',
            [
               { property_key: 'id', type: 'LargeEnum', enum_base_type: 'u16' }
            ]
         );

         const layout = calculator.calculate_schema_layout('Item', meta);
         expect(layout.total_size).to_be(2, 'total struct size');

         expect(layout.properties[0]!.size).to_be(2, 'enum size (u16)');
         expect(layout.properties[0]!.alignment).to_be(2, 'enum alignment (u16)');
         expect(layout.properties[0]!.binary_info.is_enum).to_be(true, 'enum flag');
      });

      it('should throw an error if an enum member value exceeds the base type range', () => {
         const meta = create_class_metadata(
            'InvalidItem',
            [
               { property_key: 'id', type: 'LargeEnum', enum_base_type: 'u8' }
            ]
         );

         expect(() => calculator.calculate_schema_layout('InvalidItem', meta))
            .to_throw(/enum member 'LargeEnum.B' value \(300\) exceeds the maximum value for its base type 'u8' \(255\)/, 'should enforce integer limits for enums');
      });
   });

   describe('loose validation mode', () => {
      it('should skip unresolvable properties when validation is loose', () => {
         const meta = create_class_metadata(
            'LooseStruct',
            [
               { property_key: 'valid', type: 'u32' },
               { property_key: 'invalid', type: 'UnknownTypeThatFails' },
               { property_key: 'valid_2', type: 'f64' },
            ],
            'loose'
         );

         const layout = calculator.calculate_schema_layout('LooseStruct', meta);
         expect(layout.total_size).to_be(16, 'total size after skipping invalid prop and optimizing');

         expect(layout.properties.length).to_be(2, 'only valid properties included');
         expect(layout.properties.find(p => p.property_key === 'valid_2')!.offset).to_be(0, 'valid_2 at front due to alignment');
         expect(layout.properties.find(p => p.property_key === 'valid')!.offset).to_be(8, 'valid after valid_2');
      });

      it('should throw for unresolvable wrapped properties when validation is strict (default)', () => {
         const meta = create_class_metadata(
            'StrictStruct',
            [
               { property_key: 'valid', type: 'u32' },
               { property_key: 'invalid', type: 'UnknownTypeThatFails' },
            ]
         );

         expect(() => calculator.calculate_schema_layout('StrictStruct', meta))
            .to_throw(/unknown struct type 'UnknownTypeThatFails' in file 'mock_file\.ts'/, 'strict validation should throw');
      });
   });
});