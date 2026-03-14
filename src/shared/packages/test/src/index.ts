'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/test/src/index.ts
 */

import { ENV } from '@eldritch-engine/utils/env';
import { get_runtime_args } from '@eldritch-engine/utils/std/cli';

import { TestReporter } from '@self/reporter';
import { state, root_suite } from '@self/state';
import { Expectation } from '@self/expectation';
import { run_suite_recursive } from '@self/runner';
import type { TestFunction, HookFunction, SuiteDefinition, AnyFunction } from '@self/types';

export { array_containing } from '@self/matchers';

export interface MockContext<F extends AnyFunction> {
   calls: Parameters<F>[];

   results: {
      type: 'return' | 'throw',
      value: ReturnType<F> | unknown;
   }[];

   instances: unknown[];
   invocation_call_order: number[];

   clear(): void;
   reset(): void;
   restore(): void;

   impl: F | undefined;
}

export interface Mock<F extends AnyFunction> {
   (...args: Parameters<F>): ReturnType<F>;
   mock: MockContext<F>;

   mock_implementation(fn: F): this;
   mock_return_value(val: ReturnType<F>): this;
   mock_resolved_value(val: Awaited<ReturnType<F>>): this;
   mock_restore(): void;
   mock_clear(): void;
   mock_reset(): void;
}

export function mock<F extends AnyFunction>(
   implementation?: F
): Mock<F> {
   const context: MockContext<F> = {
      calls: [],
      results: [],
      instances: [],
      invocation_call_order: [],
      //
      impl: implementation,
      //
      clear() {
         this.calls = [];
         this.results = [];
         this.instances = [];
         this.invocation_call_order = [];
      },
      //
      reset() {
         this.clear();
         this.impl = undefined;
      },
      //
      restore() {
         this.reset();
      }
   };

   const mock_fn = function (
      this: unknown,
      ...args: Parameters<F>
   ) {
      context.calls.push(args);
      context.instances.push(this);
      context.invocation_call_order.push(state.global_call_counter++);

      try {
         const result = context.impl
            ? context.impl.apply(this, args)
            : undefined;

         context.results.push({
            type: 'return',
            value: result
         });

         return result;
      } catch (e) {
         context.results.push({
            type: 'throw',
            value: e
         });

         throw e;
      }
   } as Mock<F>;

   Object.assign(mock_fn, {
      mock: context,
      //
      mock_implementation: (fn: F) => {
         context.impl = fn;

         return mock_fn;
      },
      //
      mock_return_value: (val: ReturnType<F>) => {
         context.impl = (() => val) as F;

         return mock_fn;
      },
      //
      mock_resolved_value: (val: Awaited<ReturnType<F>>) => {
         context.impl = (async () => val) as unknown as F;

         return mock_fn;
      },
      //
      mock_clear: () => context.clear(),
      mock_reset: () => context.reset(),
      mock_restore: () => context.restore(),
   });

   return mock_fn;
}

export function spy_on<T extends object, K extends keyof T>(
   object: T,
   method_name: K
): Mock<T[K] extends AnyFunction ? T[K] : AnyFunction> {
   const original = object[method_name];

   if (typeof original !== 'function') {
      throw new Error(`cannot spy on ${String(method_name)} because it is not a function`);
   }

   const mock_wrapper = mock(original as AnyFunction) as Mock<T[K] extends AnyFunction ? T[K] : AnyFunction>;
   mock_wrapper.mock.restore = () => { object[method_name] = original; };
   mock_wrapper.mock_restore = () => mock_wrapper.mock.restore();

   object[method_name] = mock_wrapper as unknown as T[K];

   return mock_wrapper;
}

export function describe(
   name: string, fn: () => void
): void {
   const new_suite: SuiteDefinition = {
      name,
      tests: [],
      children: [],
      before_each: [],
      after_each: [],
      before_all: [],
      after_all: [],
      parent: state.current_suite,
   };

   state.current_suite.children.push(new_suite);

   const previous_suite = state.current_suite;

   state.current_suite = new_suite;

   try {
      fn();
   } finally {
      state.current_suite = previous_suite;
   }
}

export function expect<T>(
   actual: T
): Expectation<T> {
   return new Expectation(actual);
}

export function it(
   name: string,
   fn: TestFunction
): void {
   state.current_suite.tests.push({
      name,
      fn,
      suite: state.current_suite
   });
}

export const test = it;
export const before_each = (fn: HookFunction) => state.current_suite.before_each.push(fn);
export const after_each = (fn: HookFunction) => state.current_suite.after_each.push(fn);
export const before_all = (fn: HookFunction) => state.current_suite.before_all.push(fn);
export const after_all = (fn: HookFunction) => state.current_suite.after_all.push(fn);

export async function run_all_registered_tests(): Promise<boolean> {
   let reporter: TestReporter | undefined;

   if (!ENV.TEST_JSON) {
      reporter = new TestReporter();
      reporter.logger.info('\n');
   }

   const args = get_runtime_args();
   const filter_str = args.get_string('filter') ?? args.get_string('f');

   let filter: RegExp | undefined;

   if (filter_str) {
      try {
         filter = new RegExp(filter_str);

         if (reporter) {
            reporter.logger.info('', `%black_bright%applying filter: ${filter_str}%r%`);
         }
      } catch (e) {
         reporter?.logger.error('', `invalid filter regex: ${filter_str}`);
      }
   }

   try {
      await run_suite_recursive(root_suite, reporter, filter);
   } catch (e) {
      if (ENV.TEST_JSON) {
         console.error(e);
      } else {
         reporter?.logger.critical(`test runner crashed: ${e instanceof Error ? e.message : String(e)}`);
      }

      return false;
   }

   return reporter
      ? reporter.print_summary()
      : true;
}

if (!ENV.TEST_MANUAL_RUN) {
   queueMicrotask(async () => {
      if (!(await run_all_registered_tests())) {
         process.exit(1);
      }
   });
}