'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/builder/builder-core-logger-filter/tests/transform.test.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import * as swc from '@swc/core/index';

import { apply_log_filter_transform } from '@self/transform';
import { parse_log_filter_rules } from '@self/parser';
import type { LogFilterTransformOptions } from '@self/types';

const PARSER_OPTIONS: swc.ParseOptions = {
   syntax: 'typescript',
   tsx: false,
   decorators: true,
   dynamicImport: true,
};

describe('log filtering transform', () => {
   const project_root = '/test/project';
   const file_path = '/test/project/src/file.ts';

   const create_options = (
      code: string,
      rules_str: string,
      default_level: string = 'info'
   ): LogFilterTransformOptions => ({
      source_code: code,
      absolute_file_path: file_path,
      project_root_path: project_root,
      filter_settings: parse_log_filter_rules(rules_str, default_level),
      parser_options: PARSER_OPTIONS,
      verbose: false
   });

   it('should replace filtered log calls with spaces of exact length', async () => {
      const code = `\
console.log('init');

logger.trace('trace msg');
logger.info('info msg');\
`;

      const strict_code = `\
import { default_logger } from 'real_logger';

const logger = default_logger.get_namespaced_logger('my::scope');

logger.trace('hidden');
logger.info('shown');\
`;

      const options = create_options(code, '', 'info');
      const result = await apply_log_filter_transform(strict_code, options);

      expect(result).to_contain(`logger.info('shown')`);
      expect(result).not.to_contain(`logger.trace('hidden')`);

      expect(result.length).to_be(strict_code.length);

      const trace_idx = strict_code.indexOf(`logger.trace('hidden')`);
      const replacement = result.substring(trace_idx, trace_idx + `logger.trace('hidden')`.length);
      expect(replacement).to_match(/^\s+$/);
   });

   it('should remove unused logger declaration if all usages are filtered', async () => {
      const code = `\
const logger = default_logger.get_namespaced_logger('trace::only');

logger.trace('msg');\
`;

      const options = create_options(code, '', 'debug');
      const result = await apply_log_filter_transform(code, options);

      expect(result).not.to_contain(`logger.trace('msg')`);
      expect(result).not.to_contain(`const logger =`);

      expect(result.length).to_be(code.length);
   });

   it('should KEEP logger declaration if at least one usage remains', async () => {
      const code = `\
const logger = default_logger.get_namespaced_logger('mixed');

logger.trace('hidden');
logger.error('shown');\
`;

      const options = create_options(code, '', 'info');
      const result = await apply_log_filter_transform(code, options);

      expect(result).not.to_contain(`logger.trace('hidden')`);
      expect(result).to_contain(`logger.error('shown')`);
      expect(result).to_contain(`const logger =`);
   });

   it('should KEEP logger declaration if passed to another function', async () => {
      const code = `\
const logger = default_logger.get_namespaced_logger('arg');

logger.trace('hidden');

other_fn(logger);\
`;

      const options = create_options(code, '', 'info');
      const result = await apply_log_filter_transform(code, options);

      expect(result).not.to_contain(`logger.trace('hidden')`);
      expect(result).to_contain(`const logger =`);
      expect(result).to_contain(`other_fn(logger)`);
   });

   it('should handle multiple loggers correctly', async () => {
      const code = `\
const l1 = default_logger.get_namespaced_logger('mod::a');
const l2 = default_logger.get_namespaced_logger('mod::b');
         
l1.trace('remove me');
l2.error('keep me');\
`;

      const options = create_options(code, 'mod::a=error, mod::b=trace', 'info');
      const result = await apply_log_filter_transform(code, options);

      expect(result).not.to_contain(`const l1`);
      expect(result).not.to_contain(`l1.trace`);

      expect(result).to_contain(`const l2`);
      expect(result).to_contain(`l2.error`);
   });
});