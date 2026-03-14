'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/builder/builder-core-logger-namespace/tests/transform.test.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import * as swc from '@swc/core/index';

import { apply_namespace_transform } from '@self/transform';
import type { PackageInfo } from '@self/types';

const SWC_PARSER_OPTIONS: swc.ParseOptions = {
   syntax: 'typescript',
   tsx: false,
   decorators: true,
   dynamicImport: true,
};

describe('apply_namespace_transform', () => {
   const mock_package_info: PackageInfo = {
      name: '@my-scope/my-package',
      root_path: '/project/src/packages/my-package',
   };

   const absolute_file_path = '/project/src/packages/my-package/src/systems/main.ts';

   it('should replace <namespace> in a simple string literal', async () => {
      const code = `\
import { default_logger } from '@eldritch-engine/logger-core';

class MySystem {
   constructor() {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      logger.info('hello');
   }
}\
`;

      const transformed = await apply_namespace_transform(
         code,
         mock_package_info,
         absolute_file_path,
         true, // readable namespace
         {
            parser_options: SWC_PARSER_OPTIONS,
            verbose: false
         }
      );

      expect(transformed).to_contain(`get_namespaced_logger('@my-scope/my-package/src/systems/main::MySystem::constructor')`);
   });

   it('should generate a hashed namespace when readable is false', async () => {
      const code = `\
import { default_logger } from '@eldritch-engine/logger-core';

class MySystem {
   update() {
      const logger = default_logger.get_namespaced_logger('<namespace>');
   }
}\
`;

      const transformed = await apply_namespace_transform(
         code,
         mock_package_info,
         absolute_file_path,
         false, // hashed namespace
         {
            parser_options: SWC_PARSER_OPTIONS,
            verbose: false
         }
      );

      expect(transformed).to_contain(`get_namespaced_logger('`);
      expect(transformed).not.to_contain('<namespace>');
      expect(transformed).not.to_contain('::MySystem::update');
   });

   it('should replace <namespace> in a template literal', async () => {
      const code = `\
const logger = default_logger.get_namespaced_logger(\`<namespace>::extra\`);\
`;

      const transformed = await apply_namespace_transform(
         code,
         mock_package_info,
         absolute_file_path,
         true,
         {
            parser_options: SWC_PARSER_OPTIONS,
            verbose: false
         }
      );

      expect(transformed).to_contain('get_namespaced_logger(`@my-scope/my-package/src/systems/main::UnknownContext::extra`)');
   });

   it('should preserve all other code and formatting', async () => {
      const code = `\
''; // this works.

import { default_logger } from '@eldritch-engine/logger-core';

// whatever this is
//

function my_global_function() {
   const logger = // some of this action
      default_logger. /* im not even sure if this is valid */
         // who even does this??
         get_namespaced_logger('<namespace>');

   logger.info('a message');
}

const my_arrow_function = () => {
   const logger = default_logger.get_namespaced_logger('<namespace>');
};

function takes_a_logger(logger: any) {}

const logger_factory = { get_logger: () => default_logger };
const suffix = 'extra';

/**
 * some random jsdoc
 */
export class MyClass {
   // another comment
   constructor() {
      const logger = default_logger.get_namespaced_logger('<namespace>');
   }

   // a "few" more comments for a sanity check
   // ...

   method() {
      const logger = default_logger.get_namespaced_logger('<namespace>');
      takes_a_logger(default_logger.get_namespaced_logger('<namespace>'));

      logger.debug({
         complex: 'object'
      });
   }

   another_method() {
      const logger = logger_factory.get_logger().get_namespaced_logger('<namespace>');

      const tpl_logger = default_logger.get_namespaced_logger(\`<namespace>:\${suffix}\`);
   }
}\
`;

      const transformed = await apply_namespace_transform(
         code,
         mock_package_info,
         absolute_file_path,
         true,
         {
            parser_options: SWC_PARSER_OPTIONS,
            verbose: false
         }
      );

      const expected_global = '@my-scope/my-package/src/systems/main::my_global_function';
      const expected_arrow = '@my-scope/my-package/src/systems/main::UnknownContext';
      const expected_constructor = '@my-scope/my-package/src/systems/main::MyClass::constructor';
      const expected_method = '@my-scope/my-package/src/systems/main::MyClass::method';
      const expected_another_method = '@my-scope/my-package/src/systems/main::MyClass::another_method';

      expect(transformed).to_contain(`get_namespaced_logger('${expected_global}')`);
      expect(transformed).to_contain(`get_namespaced_logger('${expected_arrow}')`);
      expect(transformed).to_contain(`get_namespaced_logger('${expected_constructor}')`);

      expect(transformed.match(new RegExp(expected_method, 'g'))?.length).to_be(2);
      expect(transformed).to_contain(`get_namespaced_logger('${expected_another_method}')`);
      expect(transformed).to_contain(`get_namespaced_logger(\`${expected_another_method}:\${suffix}\`)`);

      expect(transformed).to_contain('// whatever this is');
      expect(transformed).to_contain('some random jsdoc');
      expect(transformed).to_contain("complex: 'object'");
      expect(transformed).to_contain('// some of this action');
      expect(transformed).to_contain('/* im not even sure if this is valid */');
      expect(transformed).to_contain('// who even does this??');

      const lines = transformed.split('\n');
      const method_line = lines.find(l => l.includes('method() {'));
      expect(method_line?.startsWith('   ')).to_be(true);
   });

   // fuck everyone that uses emojis in code
   /*
   it('should correctly handle unicode characters that cause offset mismatch', async () => {
      const code = `\
import { default_logger } from '@eldritch-engine/logger-core';
// comment with emoji 👍

const x = "some string";

function test() {
   const logger = default_logger.get_namespaced_logger('<namespace>');
}
`;

      const transformed = await apply_namespace_transform(
         code,
         mock_package_info,
         absolute_file_path,
         true,
         {
            parser_options: SWC_PARSER_OPTIONS,
            verbose: false
         }
      );

      expect(transformed).to_contain(`get_namespaced_logger('@my-scope/my-package/src/systems/main::test')`);
      expect(transformed).to_contain('// comment with emoji 👍');
   });
   */
});