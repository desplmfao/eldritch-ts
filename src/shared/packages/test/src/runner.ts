'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/test/src/runner.ts
 */

import { ENV } from '@eldritch-engine/utils/env';

import { TestReporter } from '@self/reporter';
import type { SuiteDefinition, TestResultJson } from '@self/types';

export function get_breadcrumbs(
   suite: SuiteDefinition
): string[] {
   const path: string[] = [];

   let curr: SuiteDefinition | undefined = suite;

   while (curr?.parent) {
      path.unshift(curr.name);

      curr = curr.parent;
   }

   return path;
}

export function get_hooks_chain(
   suite: SuiteDefinition
) {
   const chain: SuiteDefinition[] = [];

   let curr: SuiteDefinition | undefined = suite;

   while (curr) {
      chain.unshift(curr);

      curr = curr.parent;
   }

   return {
      before: chain
         .flatMap(s => s.before_each),
      after: [...chain]
         .reverse()
         .flatMap(s => s.after_each)
   };
}

export function dispatch_test_event(
   event: TestResultJson,
   reporter?: TestReporter
): void {
   if (ENV.TEST_JSON) {
      console.info(`__TEST_JSON__:${JSON.stringify(event)}`);
   } else if (reporter) {
      reporter.on_event(event);
   }
}

export function suite_has_matching_tests(
   suite: SuiteDefinition,
   filter: RegExp
): boolean {
   const breadcrumbs = get_breadcrumbs(suite);

   for (const t of suite.tests) {
      const full_path = [...breadcrumbs, t.name].join(' > ');

      if (filter.test(full_path)) {
         return true;
      }
   }

   for (const child of suite.children) {
      if (suite_has_matching_tests(child, filter)) {
         return true;
      }
   }

   return false;
}

export async function run_suite_recursive(
   suite: SuiteDefinition,
   reporter?: TestReporter,
   filter?: RegExp
): Promise<void> {
   const matches_any = filter ? suite_has_matching_tests(suite, filter) : true;

   if (!matches_any) {
      return;
   }

   for (const hook of suite.before_all) {
      try {
         await hook();
      } catch (e) {
         dispatch_test_event(
            {
               type: 'suite_error',
               suite: get_breadcrumbs(suite),
               error: {
                  message: e instanceof Error
                     ? e.message
                     : String(e),
                  stack: e instanceof Error
                     ? e.stack
                     : undefined
               }
            },
            reporter
         );

         return;
      }
   }

   const hooks = get_hooks_chain(suite);
   const breadcrumbs = get_breadcrumbs(suite);

   for (const t of suite.tests) {
      const full_path = [...breadcrumbs, t.name].join(' > ');

      if (filter && !filter.test(full_path)) {
         continue;
      }

      const start = performance.now();

      dispatch_test_event(
         {
            type: 'test_start',
            name: t.name,
            suite: breadcrumbs
         },
         reporter
      );

      let error: unknown = null;

      try {
         for (const hook of hooks.before) {
            await hook();
         }

         await t.fn();
      } catch (e) {
         error = e;
      } finally {
         try {
            for (const hook of hooks.after) {
               await hook();
            }
         } catch (e) {
            if (!error) {
               error = e;
            }
         }
      }

      const duration = performance.now() - start;

      if (error) {
         dispatch_test_event(
            {
               type: 'test_end',
               name: t.name,
               suite: breadcrumbs,
               status: 'fail',
               duration_ms: duration,
               error: {
                  message: error instanceof Error
                     ? error.message
                     : String(error),
                  stack: error instanceof Error
                     ? error.stack
                     : undefined
               }
            },
            reporter
         );
      } else {
         dispatch_test_event(
            {
               type: 'test_end',
               name: t.name,
               suite: breadcrumbs,
               status: 'pass',
               duration_ms: duration
            },
            reporter
         );
      }
   }

   for (const child of suite.children) {
      await run_suite_recursive(child, reporter, filter);
   }

   for (const hook of suite.after_all) {
      try {
         await hook();
      } catch (error) {
         dispatch_test_event(
            {
               type: 'suite_error',
               suite: get_breadcrumbs(suite),
               error: {
                  message: error instanceof Error
                     ? error.message
                     : String(error),
                  stack: error instanceof Error
                     ? error.stack
                     : undefined
               }
            },
            reporter
         );
      }
   }
}