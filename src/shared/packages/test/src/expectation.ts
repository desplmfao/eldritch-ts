'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/test/src/expectation.ts
 */

import type { Matchable } from '@eldritch-engine/type-utils/index';

import { deep_equal, subset_equal } from '@eldritch-engine/utils/std/object';

import { AsymmetricMatcher, ArrayContainingMatcher, matcher_comparator } from '@self/matchers';
import type { AnyFunction, ClassConstructor, Mock } from '@self/types';

interface Equalizable {
   z_$equals(other: unknown): boolean;
}

export class AsyncExpectation<T> {
   readonly actual: Promise<T>;
   readonly negated: boolean;

   constructor(
      actual: Promise<T>,
      negated: boolean = false
   ) {
      this.actual = actual;
      this.negated = negated;
   }

   get not(): AsyncExpectation<T> {
      return new AsyncExpectation(this.actual, !this.negated);
   }

   async to_throw(
      error_match?:
         | string
         | RegExp
         | Error
         | ClassConstructor,
      context?: string
   ): Promise<void> {
      let threw = false;
      let error_thrown: unknown;

      try {
         await this.actual;
      } catch (e) {
         threw = true;
         error_thrown = e;
      }

      if (this.negated) {
         if (threw) {
            const msg = `expected promise NOT to reject, but it rejected with: ${String(error_thrown)}`;

            throw new Error(context ? `${context}: ${msg}` : msg);
         }

         return;
      }

      if (!threw) {
         const msg = 'expected promise to reject, but it resolved';

         throw new Error(context ? `${context}: ${msg}` : msg);
      }

      if (error_match) {
         this.z_$check_error(error_thrown, error_match, context);
      }
   }

   async to_be(
      expected: Matchable<Awaited<T>>,
      context?: string
   ): Promise<void> {
      new Expectation(await this.actual, this.negated).to_be(expected, context);
   }

   async to_equal(
      expected: Matchable<Awaited<T>> | AsymmetricMatcher,
      context?: string
   ): Promise<void> {
      new Expectation(await this.actual, this.negated).to_equal(expected, context);
   }

   async to_match(
      expected: string | RegExp,
      context?: string
   ): Promise<void> {
      new Expectation(await this.actual, this.negated).to_match(expected, context);
   }

   async to_match_object(
      expected: Matchable<Partial<Awaited<T>>>,
      context?: string
   ): Promise<void> {
      new Expectation(await this.actual, this.negated).to_match_object(expected, context);
   }

   async to_include_all_members(
      subset: unknown[],
      context?: string
   ): Promise<void> {
      new Expectation(await this.actual, this.negated).to_include_all_members(subset, context);
   }

   z_$check_error(
      error_thrown: unknown,
      error_match:
         | string
         | RegExp
         | Error
         | ClassConstructor,
      context?: string
   ) {
      if (typeof error_match === 'function') {
         if (!(error_thrown instanceof error_match)) {
            const actual_name = error_thrown instanceof Object
               ? error_thrown.constructor.name
               : typeof error_thrown;

            const msg = `expected error to be instance of ${error_match.name}, but got ${actual_name}`;

            throw new Error(context ? `${context}: ${msg}` : msg);
         }

         return;
      }

      const msg = error_thrown instanceof Error
         ? error_thrown.message
         : String(error_thrown);

      if (error_match instanceof RegExp) {
         if (!error_match.test(msg)) {
            throw new Error(`${context ? context + ': ' : ''}expected error to match ${error_match}, but got "${msg}"`);
         }
      } else if (typeof error_match === 'string') {
         if (!msg.includes(error_match)) {
            throw new Error(`${context ? context + ': ' : ''}expected error to include "${error_match}", but got "${msg}"`);
         }
      }
   }
}

export class Expectation<T> {
   readonly actual: T;
   readonly negated: boolean;

   constructor(
      actual: T,
      negated: boolean = false
   ) {
      this.actual = actual;
      this.negated = negated;
   }

   get not(): Expectation<T> {
      return new Expectation(this.actual, !this.negated);
   }

   get rejects(): AsyncExpectation<T extends Promise<infer U> ? U : never> {
      if (!(this.actual instanceof Promise)) {
         throw new Error('expected a Promise for .rejects');
      }

      return new AsyncExpectation(this.actual, this.negated);
   }

   get resolves(): AsyncExpectation<T extends Promise<infer U> ? U : never> {
      if (!(this.actual instanceof Promise)) {
         throw new Error('expected a Promise for .resolves');
      }

      return new AsyncExpectation(this.actual, this.negated);
   }

   to_be(
      expected: Matchable<T>,
      context?: string
   ): void {
      let passes = this.actual === expected;

      if (
         !passes
         && this.z_$is_equalizable(this.actual)
      ) {
         passes = this.actual.z_$equals(expected);
      }

      this.z_$assert(passes, () => `expected ${this.z_$fmt(this.actual)} to be ${this.z_$fmt(expected)}`, context, this.to_be);
   }

   to_equal(
      expected: Matchable<T> | AsymmetricMatcher,
      context?: string
   ): void {
      const passes = expected instanceof AsymmetricMatcher
         ? expected.matches(this.actual)
         : deep_equal(this.actual, expected);

      this.z_$assert(
         passes,
         () => {
            const expected_str = expected instanceof AsymmetricMatcher
               ? expected.toString()
               : this.z_$fmt(expected);

            return `expected ${this.z_$fmt(this.actual)} to equal ${expected_str}`;
         },
         context,
         this.to_equal
      );
   }

   to_match(
      expected: string | RegExp,
      context?: string
   ): void {
      if (typeof this.actual !== 'string') {
         this.z_$assert(false, `to_match expected string actual, got ${typeof this.actual}`, context, this.to_match);

         return;
      }

      const passes = typeof expected === 'string'
         ? this.actual.includes(expected)
         : expected.test(this.actual);

      this.z_$assert(passes, `expected "${this.actual}" to match ${expected}`, context, this.to_match);
   }

   to_match_object(
      expected: Matchable<Partial<T>> | object,
      context?: string
   ): void {
      if (
         typeof this.actual !== 'object'
         || this.actual == null
      ) {
         this.z_$assert(false, `to_match_object expected object actual, got ${typeof this.actual}`, context, this.to_match_object);

         return;
      }

      const passes = subset_equal(this.actual, expected, matcher_comparator);

      this.z_$assert(passes, () => `expected ${this.z_$fmt(this.actual)} to match subset ${this.z_$fmt(expected)}`, context, this.to_match_object);
   }

   to_be_defined(
      context?: string
   ): void {
      this.z_$assert(this.actual != null, () => `expected ${this.z_$fmt(this.actual)} to be defined`, context, this.to_be_defined);
   }

   // i treat undefined and null the same in the codebase, undefined is just cleaner because of optionals
   to_be_undefined(
      context?: string
   ): void {
      this.z_$assert(this.actual == null, () => `expected ${this.z_$fmt(this.actual)} to be undefined`, context, this.to_be_undefined);
   }

   to_be_truthy(
      context?: string
   ): void {
      this.z_$assert(!!this.actual, () => `expected ${this.z_$fmt(this.actual)} to be truthy`, context, this.to_be_truthy);
   }

   to_be_falsy(
      context?: string
   ): void {
      this.z_$assert(!this.actual, () => `expected ${this.z_$fmt(this.actual)} to be falsy`, context, this.to_be_falsy);
   }

   to_contain(
      item: unknown,
      context?: string
   ): void {
      let passes = false;

      if (Array.isArray(this.actual)) {
         passes = this.actual.includes(item);
      } else if (
         typeof this.actual === 'object'
         && 'includes' in this.actual!
         && typeof this.actual.includes === 'function'
      ) {
         passes = this.actual.includes(item);
      } else if (
         typeof this.actual === 'object'
         && 'has' in this.actual!
         && typeof this.actual.has === 'function'
      ) {
         passes = this.actual.has(item);
      } else if (typeof this.actual === 'string') {
         passes = this.actual.includes(item as string);
      } else {
         this.z_$assert(false, `to_contain used on non-iterable type: ${typeof this.actual}`, context, this.to_contain);

         return;
      }

      this.z_$assert(passes, () => `expected collection to contain ${this.z_$fmt(item)}`, context, this.to_contain);
   }

   to_contain_equal(
      item: unknown,
      context?: string
   ): void {
      let passes = false;

      const values = Array.isArray(this.actual)
         ? this.actual
         : (
            typeof this.actual === 'object'
            && 'values' in this.actual!
            && typeof this.actual.values === 'function'
         )
            ? Array.from(this.actual.values())
            : null;

      if (values) {
         passes = values.some(v => deep_equal(v, item));
      } else {
         this.z_$assert(false, `to_contain_equal used on non-iterable type: ${typeof this.actual}`, context, this.to_contain_equal);

         return;
      }

      this.z_$assert(passes, () => `expected collection to contain deep equal ${this.z_$fmt(item)}`, context, this.to_contain_equal);
   }

   to_include_all_members(
      subset: unknown[],
      context?: string
   ): void {
      const matcher = new ArrayContainingMatcher(subset);

      this.z_$assert(matcher.matches(this.actual), () => `expected array to include all members of ${this.z_$fmt(subset)}`, context, this.to_include_all_members);
   }

   to_have_length(
      expected: number,
      context?: string
   ): void {
      let length: number | undefined;

      if (this.actual != null) {
         if (
            typeof this.actual === 'string'
            || Array.isArray(this.actual)
         ) {
            length = this.actual.length;
         } else if (
            typeof this.actual === 'object'
            && 'size' in this.actual!
            && typeof this.actual.size === 'number'
         ) {
            length = this.actual.size;
         } else if (typeof this.actual === 'object') {
            const obj = this.actual as {
               length?: unknown;
               size?: unknown;
            };

            if (typeof obj.length === 'number') {
               length = obj.length;
            } else if (typeof obj.size === 'number') {
               length = obj.size;
            }
         }
      }

      if (length == null) {
         this.z_$assert(false, `to_have_length expects collection, got ${typeof this.actual}`, context, this.to_have_length);

         return;
      }

      this.z_$assert(length === expected, `expected length ${expected}, but got ${length}`, context, this.to_have_length);
   }

   to_be_instance_of(
      constructor: ClassConstructor,
      context?: string
   ): void {
      this.z_$assert(this.actual instanceof constructor, `expected instance of ${constructor.name || 'unknown class'}`, context, this.to_be_instance_of);
   }

   to_be_close_to(
      expected: number,
      precision: number = 2,
      context?: string
   ): void {
      if (typeof this.actual !== 'number') {
         this.z_$assert(false, `to_be_close_to expects number, got ${typeof this.actual}`, context, this.to_be_close_to);

         return;
      }

      const passes = Math.abs(this.actual - expected) < (Math.pow(10, -precision) / 2);

      this.z_$assert(passes, `expected ${this.actual} to be close to ${expected}`, context, this.to_be_close_to);
   }

   to_throw(
      error_match?:
         | string
         | RegExp
         | Error
         | ClassConstructor,
      context?: string
   ): void {
      if (typeof this.actual !== 'function') {
         this.z_$assert(false, 'to_throw expects a function', context, this.to_throw);

         return;
      }

      let threw = false;
      let error_thrown: unknown;

      try {
         this.actual();
      } catch (e) {
         threw = true;
         error_thrown = e;
      }

      if (this.negated) {
         if (threw) {
            this.z_$assert(false, `expected NOT to throw, but it threw: ${String(error_thrown)}`, context, this.to_throw);
         }

         return;
      }

      if (!threw) {
         this.z_$assert(false, 'expected function to throw', context, this.to_throw);

         return;
      }

      if (error_match) {
         this.z_$check_error_sync(error_thrown, error_match, context);
      }
   }

   to_have_been_called(
      context?: string
   ): void {
      if (!this.z_$is_mock(this.actual)) {
         this.z_$assert(false, 'expected a Mock function', context, this.to_have_been_called);

         return;
      }

      this.z_$assert(this.actual.mock.calls.length > 0, `expected mock to have been called`, context, this.to_have_been_called);
   }

   to_have_been_called_times(
      expected_times: number,
      context?: string
   ): void {
      if (!this.z_$is_mock(this.actual)) {
         this.z_$assert(false, 'expected a Mock function', context, this.to_have_been_called_times);

         return;
      }

      const count = this.actual.mock.calls.length;

      this.z_$assert(count === expected_times, `expected ${expected_times} calls, but was called ${count} times`, context, this.to_have_been_called_times);
   }

   to_have_been_called_with(
      ...args: any[]
   ): void {
      if (!this.z_$is_mock(this.actual)) {
         throw new Error('to_have_been_called_with expected a Mock function');
      }

      const passes = this.actual.mock.calls.some(call => deep_equal(call, args));

      this.z_$assert(passes, () => `expected mock to have been called with ${this.z_$fmt(args)}`, undefined, this.to_have_been_called_with);
   }

   to_have_been_last_called_with(
      ...args: any[]
   ): void {
      if (!this.z_$is_mock(this.actual)) {
         throw new Error('to_have_been_last_called_with expected a Mock function');
      }

      const last_call = this.actual.mock.calls[this.actual.mock.calls.length - 1];

      this.z_$assert(deep_equal(last_call, args), () => `expected last call ${this.z_$fmt(args)}, but got ${this.z_$fmt(last_call)}`, undefined, this.to_have_been_last_called_with);
   }

   to_be_greater_than(
      expected: number,
      context?: string
   ): void {
      this.z_$num_assert(this.actual, (a) => a > expected, `greater than ${expected}`, context, this.to_be_greater_than);
   }

   to_be_greater_than_or_equal(
      expected: number,
      context?: string
   ): void {
      this.z_$num_assert(this.actual, (a) => a >= expected, `greater than or equal to ${expected}`, context, this.to_be_greater_than_or_equal);
   }

   to_be_less_than(
      expected: number,
      context?: string
   ): void {
      this.z_$num_assert(this.actual, (a) => a < expected, `less than ${expected}`, context, this.to_be_less_than);
   }

   to_be_less_than_or_equal(
      expected: number,
      context?: string
   ): void {
      this.z_$num_assert(this.actual, (a) => a <= expected, `less than or equal to ${expected}`, context, this.to_be_less_than_or_equal);
   }

   z_$check_error_sync(
      error_thrown: unknown,
      error_match:
         | string
         | RegExp
         | Error
         | ClassConstructor,
      context?: string
   ) {
      if (typeof error_match === 'function') {
         if (!(error_thrown instanceof error_match)) {
            const actual_name = error_thrown instanceof Object
               ? error_thrown.constructor.name
               : typeof error_thrown;

            this.z_$assert(false, `expected error instance of ${error_match.name}, but got ${actual_name}`, context, this.to_throw);
         }

         return;
      }

      const msg = error_thrown instanceof Error
         ? error_thrown.message
         : String(error_thrown);

      if (error_match instanceof RegExp) {
         if (!error_match.test(msg)) {
            this.z_$assert(false, `expected error to match ${error_match}, but got "${msg}"`, context, this.to_throw);
         }
      } else if (typeof error_match === 'string') {
         if (!msg.includes(error_match)) {
            this.z_$assert(false, `expected error to include "${error_match}", but got "${msg}"`, context, this.to_throw);
         }
      }
   }

   z_$num_assert(
      actual: unknown,
      check: (n: number) => boolean,
      msg: string,
      context: string | undefined,
      caller: AnyFunction
   ) {
      if (typeof actual !== 'number') {
         this.z_$assert(false, `expected number, got ${typeof actual}`, context, caller);

         return;
      }

      this.z_$assert(check(actual), `expected ${actual} to be ${msg}`, context, caller);
   }

   z_$is_mock(
      val: unknown
   ): val is Mock<AnyFunction> {
      return typeof val === 'function'
         && 'mock' in val
         && typeof val.mock === 'object';
   }

   z_$is_equalizable(
      val: unknown
   ): val is Equalizable {
      return val != null
         && typeof val === 'object'
         && 'z_$equals' in val
         && typeof val.z_$equals === 'function';
   }

   z_$assert(
      passes: boolean,
      message_factory: string | (() => string),
      context?: string,
      caller?: AnyFunction
   ): void {
      if (
         this.negated
            ? passes
            : !passes
      ) {
         const message = typeof message_factory === 'function'
            ? message_factory()
            : message_factory;

         const text = context
            ? `${context}: ${message}`
            : message;

         const final_message = this.negated
            ? `[negated] ${text}`
            : text;

         const err = new Error(final_message);

         if (
            Error.captureStackTrace
            && caller
         ) {
            Error.captureStackTrace(err, caller);
         }

         throw err;
      }
   }

   z_$fmt(
      val: unknown
   ): string {
      try {
         return JSON.stringify(val);
      } catch {
         return String(val);
      }
   }
}