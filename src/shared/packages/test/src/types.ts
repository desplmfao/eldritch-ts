'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/test/src/types.ts
 */

import type { MaybePromise } from '@eldritch-engine/type-utils/index';

export type AnyFunction = (...args: any[]) => unknown;
export type ClassConstructor = new (...args: any[]) => unknown;

export interface TestStats {
   total: number;
   passed: number;
   failed: number;
   duration_ms: number;
}

export interface FailureReport {
   file?: string;
   test_name: string;
   suite: string[];
   error: {
      message: string;
      stack?: string;
   };
}

export interface TestResultTestStart {
   type: 'test_start';
   name: string;
   suite: string[];
}

export interface TestResultTestEnd {
   type: 'test_end';
   name: string;
   suite: string[];
   status: 'pass' | 'fail';
   duration_ms: number;
   error?: {
      message: string;
      stack?: string;
   };
}

export interface TestResultSuiteError {
   type: 'suite_error';
   suite: string[];
   error: {
      message: string;
      stack?: string;
   };
}

export type TestResultJson =
   | TestResultTestStart
   | TestResultTestEnd
   | TestResultSuiteError;

export interface TestReporterOptions {
   /**
    * if true, failures are stored and printed at the end
    *
    * passed tests are generally silent or minimal
    */
   deferred_mode?: boolean;
}

export type TestFunction = () => MaybePromise<void>;
export type HookFunction = () => MaybePromise<void>;

export interface TestDefinition {
   name: string;
   fn: TestFunction;
   suite: SuiteDefinition;
}

export interface SuiteDefinition {
   name: string;
   tests: TestDefinition[];
   children: SuiteDefinition[];
   before_each: HookFunction[];
   after_each: HookFunction[];
   before_all: HookFunction[];
   after_all: HookFunction[];
   parent?: SuiteDefinition;
}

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