'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/tests/layout/resolver_typeof.test.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import { MockBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';
import type { ConstantMetadata } from '@eldritch-engine/type-utils/guerrero/index';

import { TypeResolver } from '@self/layout/resolver';
import { MockCodegenStrategy } from '@self/codegen/mock';
import type { IdentifierTypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

describe('TypeResolver (typeof resolution)', () => {
   let registry: MockBuildTimeRegistry;
   let resolver: TypeResolver;
   let strategy: MockCodegenStrategy;

   const FILE_PATH = 'src/constants.ts';

   before_each(() => {
      registry = new MockBuildTimeRegistry();
      strategy = new MockCodegenStrategy();

      strategy.registry = registry;
      resolver = new TypeResolver(registry, strategy);
      strategy.resolver = resolver;
      registry.resolver = resolver;

      strategy.current_file_path = FILE_PATH;

      registry.constants.set(FILE_PATH, new Map<string, ConstantMetadata>());
   });

   function register_constant(name: string, value: any) {
      const file_map = registry.constants.get(FILE_PATH)!;
      file_map.set(name, {
         name,
         value,
         has_value: true,
         file_path: FILE_PATH,
         is_exported: true,
         start_line: 1,
         start_column: 1,
         end_line: 1,
         end_column: 10,
         start_offset: 0,
         end_offset: 10,
         imports: new Map()
      });
   }

   it('should resolve typeof for a numeric constant into a literal-like identifier', () => {
      register_constant('MAX_SIZE', 10);

      const resolved = resolver.resolve('typeof MAX_SIZE');

      expect(resolved.type_node.kind).to_be('identifier');
      expect((resolved.type_node as IdentifierTypeNode).name).to_be('10');
   });

   it('should resolve typeof for a string constant into a string literal node', () => {
      register_constant('DEFAULT_TYPE', 'u32');

      const resolved = resolver.resolve('typeof DEFAULT_TYPE');

      expect(resolved.type_node.kind).to_be('identifier');
      expect((resolved.type_node as IdentifierTypeNode).name).to_be('u32');
   });

   it('should resolve typeof correctly when nested inside a generic fixed_arr', () => {
      register_constant('BUFFER_LEN', 4);

      const resolved = resolver.resolve('fixed_arr<f32, typeof BUFFER_LEN>');

      expect(resolved.binary_type_info.element_count).to_be(4, 'should resolve element count from constant');
      expect(resolved.binary_type_info.size).to_be(16, 'should calculate total size (4 * 4 bytes)');
   });

   it('should resolve typeof correctly when nested inside a tuple', () => {
      register_constant('HEAD_SIZE', 2);

      const resolved = resolver.resolve('[u8, typeof HEAD_SIZE]');

      expect(resolved.binary_type_info.element_count).to_be(2, 'should treat [T, typeof N] as fixed array if N is numeric');
      expect(resolved.binary_type_info.size).to_be(2, '2 * 1 byte = 2');
   });

   it('should handle boolean constants', () => {
      register_constant('IS_ENABLED', true);

      const resolved = resolver.resolve('typeof IS_ENABLED');

      expect(resolved.type_node.kind).to_be('identifier');
      expect((resolved.type_node as IdentifierTypeNode).name).to_be('true');
   });

   it('should throw an error if the symbol cannot be found in the registry', () => {
      expect(() => {
         resolver.resolve('typeof MISSING_CONST');
      }).to_throw(/failed to resolve 'typeof MISSING_CONST': symbol not found/);
   });

   it('should throw an error if the constant has no static value', () => {
      const file_map = registry.constants.get(FILE_PATH)!;
      file_map.set('DYNAMIC_VAL', {
         name: 'DYNAMIC_VAL',
         has_value: false,
         file_path: FILE_PATH,
         is_exported: true,
         start_line: 1,
         start_column: 1,
         end_line: 1,
         end_column: 1,
         start_offset: 0,
         end_offset: 0,
         imports: new Map()
      });

      expect(() => {
         resolver.resolve('typeof DYNAMIC_VAL');
      }).to_throw(/has no static value/);
   });

   it('should resolve constants across module boundaries using the registry', () => {
      const OTHER_FILE = 'src/other.ts';
      registry.constants.set(OTHER_FILE, new Map());

      const other_file_map = registry.constants.get(OTHER_FILE)!;
      other_file_map.set('EXTERNAL_CONST', {
         name: 'EXTERNAL_CONST',
         value: 64,
         has_value: true,
         file_path: OTHER_FILE,
         is_exported: true,
         start_line: 1,
         start_column: 1,
         end_line: 1,
         end_column: 1,
         start_offset: 0,
         end_offset: 0,
         imports: new Map()
      });

      registry.resolve_canonical_identifier = (name: string, context: string) => {
         if (
            name === 'EXTERNAL_CONST'
            && context === FILE_PATH
         ) {
            return {
               name: 'EXTERNAL_CONST',
               file_path: OTHER_FILE
            };
         }

         return {
            name,
            file_path: context
         };
      };

      const resolved = resolver.resolve('typeof EXTERNAL_CONST');
      expect((resolved.type_node as IdentifierTypeNode).name).to_be('64');
   });
});