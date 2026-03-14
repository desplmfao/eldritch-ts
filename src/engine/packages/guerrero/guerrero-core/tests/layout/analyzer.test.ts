'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/tests/layout/analyzer.test.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { MetadataClassExtracted, MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';
import { MockBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';

import { SchemaLayoutCalculator } from '@self/layout/calculator';
import { SchemaAnalyzer } from '@self/layout/analyzer';
import { TypeResolver } from '@self/layout/resolver';

import { MockCodegenStrategy } from '@self/codegen/mock';

const create_class_metadata = (
   class_name: string,
   properties_array: {
      property_key: string;
      type: string;
   }[]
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
      members: new Map()
   };
};

describe('SchemaAnalyzer', () => {
   let mock_registry: MockBuildTimeRegistry;
   let calculator: SchemaLayoutCalculator;
   let mock_strategy: MockCodegenStrategy;

   before_each(() => {
      mock_registry = new MockBuildTimeRegistry();
      mock_strategy = new MockCodegenStrategy();
      mock_strategy.registry = mock_registry;

      mock_registry.resolver = new TypeResolver(mock_registry, mock_strategy);
      mock_strategy.resolver = mock_registry.resolver;

      calculator = new SchemaLayoutCalculator(mock_registry, mock_registry.resolver);
   });

   it('should correctly identify padding in an unoptimized struct (now optimized by calculator)', () => {
      const meta = create_class_metadata(
         'AutoOptimized',
         [
            { property_key: 'a', type: 'u8' },
            { property_key: 'b', type: 'u64' },
            { property_key: 'c', type: 'u16' },
         ]
      );

      const layout = calculator.calculate_schema_layout('AutoOptimized', meta);
      expect(layout.total_size).to_be(16, 'optimized struct size');

      const analysis = SchemaAnalyzer.analyze(layout);
      expect(analysis.original_padding).to_be(5, 'original padding calculation (16 - 11)');
      expect(analysis.wasted_percentage).to_be_close_to(5 / 16, 2, 'wasted space percentage');
   });

   it('should suggest an optimal layout that reduces or maintains size', () => {
      const meta = create_class_metadata(
         'NeedsOptimizing',
         [
            { property_key: 'a', type: 'u8' },
            { property_key: 'b', type: 'u32' },
            { property_key: 'c', type: 'u16' },
            { property_key: 'd', type: 'u64' },
         ]
      );

      const layout = calculator.calculate_schema_layout('NeedsOptimizing', meta);

      expect(layout.total_size).to_be(16, 'unoptimized initial size');

      const analysis = SchemaAnalyzer.analyze(layout);

      expect(analysis.optimal_layout.suggested_property_order).to_equal(['d', 'b', 'c', 'a'], 'suggested property reorder (alignment descending)');
      expect(analysis.optimal_layout.optimal_size).to_be(16, 'optimized total size');
      expect(analysis.optimal_layout.optimal_padding).to_be(1, 'optimized padding count');
      expect(analysis.optimal_layout.optimal_size).to_be_less_than_or_equal(analysis.original_size, 'optimized size check against original');
   });

   it('should identify an already optimal struct as optimal', () => {
      const meta = create_class_metadata(
         'AlreadyOptimal',
         [
            { property_key: 'a', type: 'u64' },
            { property_key: 'b', type: 'u32' },
            { property_key: 'c', type: 'u16' },
            { property_key: 'd', type: 'u8' },
         ]
      );

      const layout = calculator.calculate_schema_layout('AlreadyOptimal', meta);
      expect(layout.total_size).to_be(16, 'struct total size');

      const analysis = SchemaAnalyzer.analyze(layout);
      expect(analysis.original_padding).to_be(1, 'original padding');
      expect(analysis.optimal_layout.optimal_size).to_be(16, 'optimized size match');
      expect(analysis.optimal_layout.optimal_padding).to_be(1, 'optimized padding match');
      expect(analysis.optimal_layout.suggested_property_order).to_equal(['a', 'b', 'c', 'd'], 'property order should remain same');
   });

   it('should handle nested structs correctly', () => {
      const nested_meta = create_class_metadata(
         'Nested',
         [
            { property_key: 'x', type: 'u8' },
            { property_key: 'y', type: 'u32' },
         ]
      );

      const nested_layout = calculator.calculate_schema_layout('Nested', nested_meta);
      mock_registry.add_layout('Nested', nested_layout);

      const parent_meta = create_class_metadata(
         'Parent',
         [
            { property_key: 'a', type: 'u16' },
            { property_key: 'b', type: 'Nested' },
         ]
      );

      const layout = calculator.calculate_schema_layout('Parent', parent_meta);
      expect(layout.total_size).to_be(12, 'total size with nested struct');

      const analysis = SchemaAnalyzer.analyze(layout);
      expect(analysis.original_padding).to_be(2, 'padding calculation with nested');
      expect(analysis.optimal_layout.suggested_property_order).to_equal(['b', 'a'], 'nested struct (align 4) should come before u16 (align 2)');
      expect(analysis.optimal_layout.optimal_size).to_be(12, 'optimized size check');
      expect(analysis.optimal_layout.optimal_padding).to_be(2, 'optimized padding check');
   });

   it('should treat bitfields as a single u32 for analysis', () => {
      const meta_with_bits: MetadataClassExtracted = {
         file_path: 'mock.ts',
         class_name: 'BitPackTest',
         properties: [
            {
               property_key: 'a',
               type: 'u8',
               order: 0,
               start_line: 1,
               end_line: 1,
               start_offset: 0,
               start_column: 0,
               end_column: 0,
               end_offset: 0,
               is_guerrero_wrapped: true
            },
            {
               property_key: 'b',
               type: 'bool',
               bits: 1,
               order: 1,
               start_line: 1,
               end_line: 1,
               start_offset: 0,
               start_column: 0,
               end_column: 0,
               end_offset: 0,
               is_guerrero_wrapped: true
            },
            {
               property_key: 'c',
               type: 'u64',
               order: 2,
               start_line: 1,
               end_line: 1,
               start_column: 0,
               start_offset: 0,
               end_column: 0,
               end_offset: 0,
               is_guerrero_wrapped: true
            },
         ],
         is_reflectable: true,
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
         is_exported: true
      };

      const layout = calculator.calculate_schema_layout('BitPackTest', meta_with_bits);
      expect(layout.total_size).to_be(16, 'bit-packed struct total size');

      const analysis = SchemaAnalyzer.analyze(layout);
      expect(analysis.original_padding).to_be(3, 'original padding for bitfield mix');
      expect(analysis.optimal_layout.suggested_property_order).to_equal(['c', 'b', 'a'], 'u64 (align 8) should come first');
      expect(analysis.optimal_layout.optimal_size).to_be(16, 'optimized bitfield size');
      expect(analysis.optimal_layout.optimal_padding).to_be(3, 'optimized bitfield padding');
   });
});