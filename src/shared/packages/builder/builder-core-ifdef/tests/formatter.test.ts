'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/builder/builder-core-ifdef/tests/formatter.test.ts
 */

import { describe, it, expect, mock } from '@eldritch-engine/test/index';

import { format_content_stack } from '../src/formatter';
import { parse_ifdef_filter_rules } from '../src/rules';
import type { PluginLogicSettings, WarnCallback } from '../src/types';

describe('format_content_stack granular integration', () => {
   const warn_fn = mock<WarnCallback>();

   const source = `\
// line 1
//\/ #if FEATURE_X
const x = "enabled";
//\/ #endif
// line 5\
`;

   const rules = parse_ifdef_filter_rules('pkg-a:FEATURE_X=true,pkg-b:FEATURE_X=false');

   it('should keep code when package matches a "true" rule', () => {
      const settings: PluginLogicSettings = {
         package_name: 'pkg-a',
         ifdef_rules: rules,
         variables: {
            FEATURE_X: false
         }
      };

      const result = format_content_stack(source, 'test.ts', settings, warn_fn);

      expect(result).to_contain('const x = "enabled";');
   });

   it('should prune code when package matches a "false" rule', () => {
      const settings: PluginLogicSettings = {
         package_name: 'pkg-b',
         ifdef_rules: rules,
         variables: {
            FEATURE_X: true
         }
      };

      const result = format_content_stack(source, 'test.ts', settings, warn_fn);

      expect(result).not.to_contain('const x = "enabled";');
      expect(result.split('\n')[2]).to_be('');
   });

   it('should fall back to global variables if package does not match any rule', () => {
      const settings: PluginLogicSettings = {
         package_name: 'other-pkg',
         ifdef_rules: rules,
         variables: { FEATURE_X: true }
      };

      const result = format_content_stack(source, 'test.ts', settings, warn_fn);
      expect(result).to_contain('const x = "enabled";');
   });

   it('should handle complex mixed rules and regex matching in integration', () => {
      const complex_source = `\
//\/ #if IS_ENGINE
import '@eldritch-engine/core';
//\/ #endif
//\/ #if IS_SAFETY_ENABLED
check_bounds();
//\/ #endif\
`;

      const complex_rules = parse_ifdef_filter_rules('/^@eldritch-engine\\/.*/:IS_ENGINE=true,*ecs-core:IS_SAFETY_ENABLED=true');

      const ecs_settings: PluginLogicSettings = {
         package_name: '@eldritch-engine/ecs-core',
         ifdef_rules: complex_rules,
         variables: {
            IS_ENGINE: false,
            IS_SAFETY_ENABLED: false
         }
      };

      const ecs_result = format_content_stack(complex_source, 'test.ts', ecs_settings, warn_fn);
      expect(ecs_result).to_contain(`import '@eldritch-engine/core';`);
      expect(ecs_result).to_contain('check_bounds();');

      const math_settings: PluginLogicSettings = {
         package_name: '@eldritch-engine/math',
         ifdef_rules: complex_rules,
         variables: {
            IS_ENGINE: false,
            IS_SAFETY_ENABLED: false
         }
      };

      const math_result = format_content_stack(complex_source, 'test.ts', math_settings, warn_fn);
      expect(math_result).to_contain(`import '@eldritch-engine/core';`);
      expect(math_result).not.to_contain('check_bounds();');
   });
});