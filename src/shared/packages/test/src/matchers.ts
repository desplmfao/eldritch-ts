'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/test/src/matchers.ts
 */

import { deep_equal } from '@eldritch-engine/utils/std/object';

export abstract class AsymmetricMatcher {
   abstract matches(actual: unknown): boolean;
   abstract toString(): string;
}

export class ArrayContainingMatcher extends AsymmetricMatcher {
   constructor(readonly sample: unknown[]) {
      super();
   }

   matches(
      actual: unknown
   ): boolean {
      const actual_arr = Array.isArray(actual)
         ? actual
         : (
            actual instanceof Object
            && 'length' in actual
            && typeof (actual as ArrayLike<unknown>).length === 'number'
         )
            ? Array.from(actual as ArrayLike<unknown>)
            : null;

      if (!actual_arr) {
         return false;
      }

      for (const item of this.sample) {
         let found = false;

         for (const actual_item of actual_arr) {
            if (deep_equal(actual_item, item)) {
               found = true;

               break;
            }
         }

         if (!found) {
            return false;
         }
      }

      return true;
   }

   toString(): string {
      return `ArrayContaining(${JSON.stringify(this.sample)})`;
   }
}

export function array_containing(
   sample: unknown[]
): AsymmetricMatcher {
   return new ArrayContainingMatcher(sample);
}

export function matcher_comparator(
   actual: unknown,
   expected: unknown
): boolean | undefined {
   if (expected instanceof AsymmetricMatcher) {
      return expected.matches(actual);
   }

   return;
}