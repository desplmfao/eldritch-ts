'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/scripts/test_pkg.ts
 */

import { default as path } from 'node:path';

import { find_git_root, find_package_root_and_name } from '@eldritch-engine/utils/misc';
import { get_runtime_args } from '@eldritch-engine/utils/std/cli';

async function main() {
   try {
      const args = get_runtime_args();

      const run_only = args.get_bool('run-only');
      const specific_file = args.get_positional(0);

      const current_dir = process.cwd();
      const project_root = await find_git_root(current_dir);
      const package_info = await find_package_root_and_name(current_dir);

      if (
         !project_root
         || !package_info
      ) {
         console.error('fatal: could not determine project or package root. ensure script is run from a valid package directory');

         process.exit(1);
      }

      const target_name = specific_file ? `file: ${specific_file}` : `package: ${package_info.package_name}`;
      console.info(`--- preparing to test ${target_name} ---`);

      const passthrough_args = process.argv.slice(2);

      if (!run_only) {
         const compile_script_path = path.join(project_root, 'scripts', 'compile_tests.ts');

         console.info(`1. invoking compiler...`);

         const compile_args = [
            'bun',
            compile_script_path,
            '-c',
            package_info.package_name,
            '--include-ignored',
            ...passthrough_args
         ];

         const compile_proc = Bun.spawnSync(
            compile_args,
            {
               stdio: ['inherit', 'inherit', 'inherit'],
               env: {
                  ...process.env
               }
            }
         );

         if (compile_proc.exitCode !== 0) {
            console.error(`\n--- compilation failed for ${package_info.package_name} ---`);

            process.exit(1);
         }
      } else {
         console.info(`1. skipping compilation (--run-only)`);
      }

      const runner_script_path = path.join(project_root, 'scripts', 'run_tests.ts');

      console.info(`\n2. executing tests...`);

      const runner_args = [
         'bun',
         runner_script_path,
         '-c',
         package_info.package_name,
         '--include-ignored',
         ...passthrough_args
      ];

      const test_proc = Bun.spawnSync(
         runner_args,
         {
            stdio: ['inherit', 'inherit', 'inherit'],
            env: { ...process.env }
         }
      );

      if (test_proc.exitCode !== 0) {
         console.error(`\n--- tests failed for ${package_info.package_name} ---`);

         process.exit(1);
      }

      console.info(`\n--- tests passed for ${package_info.package_name} ---`);
   } catch (error) {
      console.error(`an unexpected error occurred while testing package:`, error);

      process.exit(1);
   }
}

main();