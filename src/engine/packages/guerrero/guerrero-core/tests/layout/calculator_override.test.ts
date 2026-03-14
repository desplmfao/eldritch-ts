'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/tests/layout/calculator_override.test.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { MetadataClassExtracted, MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';
import { MockBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';

import { SchemaLayoutCalculator } from '@self/layout/calculator';
import { TypeResolver } from '@self/layout/resolver';

import { MockCodegenStrategy } from '@self/codegen/mock';

describe('SchemaLayoutCalculator - overrides', () => {
   let mock_registry: MockBuildTimeRegistry;
   let calculator: SchemaLayoutCalculator;
   let mock_strategy: MockCodegenStrategy;

   const create_class_metadata = (
      class_name: string,
      properties_array: {
         property_key: string,
         type: string,
      }[],
      extends_name?: string,
      validation?: 'strict' | 'loose'
   ): MetadataClassExtracted => {
      const properties: MetadataProperty[] = properties_array.map(
         (p, index) => ({
            property_key: p.property_key,
            type: p.type,
            order: index,
            start_line: 1,
            start_column: 0,
            start_offset: 0,
            end_line: 1,
            end_column: 0,
            end_offset: 0,
            is_guerrero_wrapped: true
         })
      );

      return {
         file_path: 'mock_file.ts',
         class_name,
         properties,
         is_reflectable: true,
         is_exported: false,
         definition_type: 'struct',
         extends_type_names: extends_name
            ? [extends_name]
            : undefined,
         start_line: 1,
         start_column: 0,
         start_offset: 0,
         end_line: 1,
         end_column: 0,
         end_offset: 0,
         class_body_start: {
            line: 1,
            column: 1
         },
         class_body_start_offset: 0,
         class_body_end: {
            line: 1,
            column: 1
         },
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
      mock_registry.calculator = calculator;
   });

   it('should correctly calculate size 4 when Child overrides Base property, preventing double allocation', () => {
      const base_meta = create_class_metadata(
         'Base',
         [
            {
               property_key: 'val',
               type: 'u32'
            }
         ]
      );

      mock_registry.metadata.set('mock_file.ts', new Map([['Base', base_meta]]));

      const child_meta = create_class_metadata(
         'Child',
         [
            {
               property_key: 'val',
               type: 'u32',
            }
         ],
         'Base'
      );

      mock_registry.metadata.get('mock_file.ts')!.set('Child', child_meta);

      const child_layout = calculator.calculate_schema_layout('Child', child_meta);

      expect(child_layout.total_size).to_be(4, 'Child size should be 4, meaning val was reused');

      const val_prop = child_layout.properties.find(p => p.property_key === 'val');
      expect(val_prop).to_be_defined();
      expect(val_prop!.offset).to_be(0, 'Child.val should be at offset 0');
      expect(val_prop!.is_inherited).to_be(false, 'Child.val is an override, not inherited');
   });

   it('should correctly calculate size 8 when Child ADDS a property instead of overriding', () => {
      const base_meta = create_class_metadata(
         'Base2',
         [
            {
               property_key: 'val',
               type: 'u32'
            }
         ]
      );

      mock_registry.metadata.set('mock_file.ts', new Map([['Base2', base_meta]]));

      const child_meta = create_class_metadata(
         'Child2',
         [
            {
               property_key: 'val2',
               type: 'u32'
            }
         ],
         'Base2'
      );

      mock_registry.metadata.get('mock_file.ts')!.set('Child2', child_meta);

      const child_layout = calculator.calculate_schema_layout('Child2', child_meta);

      expect(child_layout.total_size).to_be(8, 'Child2 size should be 8 (4 inherited + 4 new)');

      const val_prop = child_layout.properties.find(p => p.property_key === 'val');
      const val2_prop = child_layout.properties.find(p => p.property_key === 'val2');

      expect(val_prop).to_be_defined('inherited prop exists');
      expect(val_prop!.offset).to_be(0);

      expect(val2_prop).to_be_defined('new prop exists');
      expect(val2_prop!.offset).to_be(4, 'new prop appended after parent');
   });

   describe('loose mode resilience', () => {
      it('should correctly flag overrides in loose mode even if type is unresolvable', () => {
         const base_meta = create_class_metadata(
            'LooseBase',
            [
               {
                  property_key: 'id',
                  type: 'u32'
               }
            ]
         );

         mock_registry.metadata.set('mock_file.ts', new Map([['LooseBase', base_meta]]));

         const child_meta = create_class_metadata(
            'LooseChild',
            [
               {
                  property_key: 'id',
                  type: 'MissingType'
               }
            ],
            'LooseBase',
            'loose'
         );

         mock_registry.metadata.get('mock_file.ts')!.set('LooseChild', child_meta);

         const layout = calculator.calculate_schema_layout('LooseChild', child_meta);

         expect(layout.total_size).to_be(4, 'should maintain parent size');

         const id_prop = layout.properties.find(p => p.property_key === 'id');
         expect(id_prop).to_be_defined();
         expect(id_prop!.is_override).to_be(true, 'should be marked as override');
         expect(id_prop!.is_inherited).to_be(false, 'should NOT be marked as inherited');
      });

      it('should correctly calculate size in loose mode with valid overrides', () => {
         const base_meta = create_class_metadata(
            'LooseBaseValid',
            [
               {
                  property_key: 'id',
                  type: 'u32'
               }
            ]
         );

         mock_registry.metadata.set('mock_file.ts', new Map([['LooseBaseValid', base_meta]]));

         const child_meta = create_class_metadata(
            'LooseChildValid',
            [
               {
                  property_key: 'id',
                  type: 'u32'
               }
            ],
            'LooseBaseValid',
            'loose'
         );

         mock_registry.metadata.get('mock_file.ts')!.set('LooseChildValid', child_meta);

         const layout = calculator.calculate_schema_layout('LooseChildValid', child_meta);

         expect(layout.total_size).to_be(4);
         expect(layout.properties[0]!.is_override).to_be(true);
      });
   });
});