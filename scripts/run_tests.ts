'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/scripts/run_tests.ts
 */

import { Glob } from 'bun';
import { default as path } from 'node:path';
import { default as fs } from 'node:fs/promises';

import { resolve_all_packages } from '@eldritch-engine/builder-core/index';

import { find_git_root } from '@eldritch-engine/utils/misc';
import { ENV } from '@eldritch-engine/utils/env';

import { TestReporter } from '@eldritch-engine/test/reporter';
import type { TestResultJson } from '@eldritch-engine/test/types';
import { get_runtime_args } from '@eldritch-engine/utils/std/cli';

async function get_test_ignore_list(project_root: string): Promise<Set<string>> {
   const ignore_file = path.join(project_root, '.testignore');
   const ignore_set = new Set<string>();

   try {
      const content = await fs.readFile(ignore_file, 'utf-8');
      const lines = content.split('\n');

      for (const line of lines) {
         const trimmed = line.trim();

         if (
            trimmed
            && !trimmed.startsWith('#')
         ) {
            ignore_set.add(path.resolve(project_root, trimmed));
         }
      }
   } catch (e) {
      // ignore
   }

   return ignore_set;
}

async function main() {
   const args = get_runtime_args();

   const target_package_name = args.get_string('c');
   const specific_file = args.get_string('file') ?? args.get_positional(0);

   const deferred_mode = args.get_bool('deferred-errors')
      || ENV.TEST_DEFERRED_ERRORS;

   const include_ignored = args.get_bool('include-ignored');

   const project_root = await find_git_root(process.cwd())
      || process.cwd();

   const ignored_paths = include_ignored
      ? new Set<string>()
      : await get_test_ignore_list(project_root);

   let search_dir = project_root;

   if (target_package_name) {
      const all_packages = await resolve_all_packages(project_root);
      const package_path = all_packages.package_paths_map.get(target_package_name);

      if (!package_path) {
         console.error(`[test runner] could not find path for package '${target_package_name}'`);
         process.exit(1);
      }

      search_dir = package_path;
   }

   let pattern = `**/tests-dist/**/*.test.*`;

   if (specific_file) {
      const filename = path.basename(specific_file, '.test.ts');
      pattern = `**/tests-dist/**/${filename}.test.*`;
   }

   const glob = new Glob(pattern);
   const files: string[] = [];

   console.info(`[test runner] scanning directory: ${search_dir}`);
   console.info(`[test runner] pattern: ${pattern}`);

   if (include_ignored) {
      console.info(`[test runner] including explicitly ignored packages`);
   }

   for await (const file of glob.scan({ cwd: search_dir, absolute: true })) {
      const is_ignored = Array.from(ignored_paths)
         .some((ignored) => file.startsWith(ignored));

      if (is_ignored) {
         continue;
      }

      if (
         file.endsWith('.test.js')
         || file.endsWith('.test.ts')
      ) {
         files.push(file);
      }
   }

   if (files.length === 0) {
      console.warn('[test runner] no compiled test files found. did you run scripts/compile_tests.ts?');
      process.exit(0);
   }

   console.info(`[test runner] found ${files.length} test file(s). execution starting...\n`);

   const reporter = new TestReporter({ deferred_mode });
   let files_processed = 0;

   // collect all original args except node/bun path and script path
   const passthrough_args = process.argv.slice(2);

   for (const file of files) {
      const relative_path = path.relative(project_root, file);
      files_processed++;

      reporter.print_file_header(relative_path, files_processed, files.length);

      const proc = Bun.spawn(
         ['bun', 'run', file, ...passthrough_args],
         {
            stdout: 'pipe',
            stderr: 'pipe',
            env: {
               ...process.env,
               FORCE_COLOR: '1',
               TEST_JSON: '1',
            }
         }
      );

      const stdout_reader = (proc.stdout as ReadableStream<Uint8Array<ArrayBuffer>>).getReader();
      const stderr_reader = (proc.stderr as ReadableStream<Uint8Array<ArrayBuffer>>).getReader();

      let stdout_buffer = '';
      let file_failed = false;

      const process_output = async () => {
         while (true) {
            const { done, value } = await stdout_reader.read();

            if (done) {
               break;
            }

            const chunk = new TextDecoder().decode(value);
            stdout_buffer += chunk;

            const lines = stdout_buffer.split('\n');
            stdout_buffer = lines.pop() ?? '';

            for (const line of lines) {
               if (line.startsWith('__TEST_JSON__:')) {
                  try {
                     const json_str = line.substring('__TEST_JSON__:'.length);
                     const event: TestResultJson = JSON.parse(json_str);

                     reporter.on_event(event, relative_path);

                     if (
                        event.type === 'test_end'
                        && event.status === 'fail'
                     ) {
                        file_failed = true;
                     } else if (event.type === 'suite_error') {
                        file_failed = true;
                     }

                  } catch (e) {
                     console.log(line);
                  }
               } else {
                  if (line.trim().length > 0) {
                     console.log(line);
                  }
               }
            }
         }
      };

      const process_error = async () => {
         while (true) {
            const { done, value } = await stderr_reader.read();

            if (done) {
               break;
            }

            process.stderr.write(value);
         }
      };

      await Promise.all([process_output(), process_error(), proc.exited]);

      if (proc.exitCode !== 0) {
         file_failed = true;

         if (!deferred_mode) {
            console.error(`!!! process exited with code ${proc.exitCode}`);
         }
      }

      reporter.print_file_status(file_failed);
   }

   const success = reporter.print_summary();

   process.exit(success ? 0 : 1);
}

await main();