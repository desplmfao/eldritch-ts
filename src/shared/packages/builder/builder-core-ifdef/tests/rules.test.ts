'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/builder/builder-core-ifdef/tests/rules.test.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { parse_ifdef_filter_rules, get_merged_variables } from '../src/rules';

describe('ifdef granular rules', () => {
   describe('parse_ifdef_filter_rules', () => {
      it('should parse simple glob rules with boolean values', () => {
         const input = 'ecs-*:SAFETY=true,math:SIMD=false';
         const rules = parse_ifdef_filter_rules(input);

         expect(rules.length).to_be(2);

         expect(rules[0]!.original_pattern).to_be('ecs-*');
         expect(rules[0]!.key).to_be('SAFETY');
         expect(rules[0]!.value).to_be(true);
         expect(rules[0]!.pattern.test('ecs-core')).to_be(true);
         expect(rules[0]!.pattern.test('math')).to_be(false);

         expect(rules[1]!.original_pattern).to_be('math');
         expect(rules[1]!.key).to_be('SIMD');
         expect(rules[1]!.value).to_be(false);
      });

      it('should parse numeric values correctly', () => {
         const input = 'pkg:LEVEL=10,pkg:ZERO=0';
         const rules = parse_ifdef_filter_rules(input);

         expect(rules[0]!.value).to_be(10);
         expect(rules[1]!.value).to_be(0);
      });

      it('should parse regex patterns in rules', () => {
         const input = '/^@eldritch\\/.*$/:INTERNAL=true';
         const rules = parse_ifdef_filter_rules(input);

         expect(rules.length).to_be(1);
         expect(rules[0]!.pattern.test('@eldritch/ecs-core')).to_be(true);
         expect(rules[0]!.pattern.test('other-pkg')).to_be(false);
      });

      it('should handle malformed rules gracefully by skipping them', () => {
         const input = 'valid:A=1,invalid_rule,also_invalid:B';
         const rules = parse_ifdef_filter_rules(input);

         expect(rules.length).to_be(1);
         expect(rules[0]!.key).to_be('A');
      });
   });

   describe('get_merged_variables', () => {
      const base_vars = {
         DEBUG: false,
         VERSION: 1
      };

      const rules = parse_ifdef_filter_rules('ecs-*:DEBUG=true,math:VERSION=2,math:SIMD=true');

      it('should return base variables if no package name is provided', () => {
         const merged = get_merged_variables(undefined, base_vars, rules);
         expect(merged).to_equal(base_vars);
      });

      it('should apply overrides for a matching package name (glob)', () => {
         const merged = get_merged_variables('ecs-core', base_vars, rules);

         expect(merged['DEBUG']).to_be(true, 'DEBUG should be overridden');
         expect(merged['VERSION']).to_be(1, 'VERSION should remain unchanged');
      });

      it('should apply multiple overrides for a matching package name', () => {
         const merged = get_merged_variables('math', base_vars, rules);

         expect(merged['VERSION']).to_be(2, 'VERSION should be overridden');
         expect(merged['SIMD']).to_be(true, 'SIMD should be added');
         expect(merged['DEBUG']).to_be(false, 'DEBUG should remain from base');
      });

      it('should not apply overrides if the package name does not match', () => {
         const merged = get_merged_variables('renderer', base_vars, rules);
         expect(merged).to_equal(base_vars);
      });
   });
});