'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/tests/layout/resolver_intersection.test.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import { MockBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';
import type { MetadataClassExtracted } from '@eldritch-engine/type-utils/guerrero/index';

import { TypeResolver } from '@self/layout/resolver';
import { MockCodegenStrategy } from '@self/codegen/mock';

describe('TypeResolver (intersection logic)', () => {
   let registry: MockBuildTimeRegistry;
   let resolver: TypeResolver;
   let strategy: MockCodegenStrategy;

   before_each(() => {
      registry = new MockBuildTimeRegistry();
      strategy = new MockCodegenStrategy();
      strategy.registry = registry;
      resolver = new TypeResolver(registry, strategy);
      strategy.resolver = resolver;
      registry.resolver = resolver;
      strategy.current_file_path = 'mock_file.ts';

      const vec3_meta: MetadataClassExtracted = {
         class_name: 'Vec3',
         definition_type: 'struct',
         is_reflectable: true,
         is_exported: true,
         file_path: 'mock_file.ts',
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
         properties: []
      };

      registry.metadata.set('mock_file.ts', new Map([['Vec3', vec3_meta]]));
   });

   it('should resolve a logic layout intersection correctly', () => {
      const type_string = '(Vec3 & fixed_arr<f32, 3>) & { z_$guerrero: true }';

      const resolved = resolver.resolve(type_string);

      expect(resolved.canonical_string).to_be('Vec3', 'canonical string should be the logic class name');
      expect(resolved.is_builtin).to_be(false, 'should typically masquerade as user type (or based on layout source)');
      expect(resolved.binary_type_info.size).to_be(12, 'binary size should match layout');
      expect(resolved.binary_type_info.element_count).to_be(3, 'should be array-like');
      expect(resolved.binary_type_info.alignment).to_be(4, 'alignment should match element');

      const layout = registry.get_schema_layout('Vec3', 'mock_file.ts');

      expect(layout).to_be_defined('schema layout should be registered for Vec3');
      expect(layout!.total_size).to_be(12, 'registered layout size match');
   });

   it('should resolve intersection without explicit marker (just class & layout)', () => {
      const type_string = '(Vec3 & fixed_arr<f32, 3>)';

      expect(() => resolver.resolve(type_string)).to_throw(/unsupported structural type/, 'without marker, standard resolution fails on intersection');
   });

   it('should handle order independence within intersection', () => {
      const type_string = '(fixed_arr<u8, 4> & Vec3) & { z_$guerrero: true }';

      const resolved = resolver.resolve(type_string);

      expect(resolved.canonical_string).to_be('Vec3');
      expect(resolved.binary_type_info.size).to_be(4, '4 * u8(1) = 4');
   });
});