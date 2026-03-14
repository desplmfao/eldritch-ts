'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/utils/src/std/collections/deep_set.ts
 */

import { deep_equal } from '@self/std/object';

export class DeepSet<T> {
   z_$values: T[] = [];

   constructor(values?: Iterable<T> | null) {
      if (values) {
         for (const value of values) {
            this.add(value);
         }
      }
   }

   get size(): number {
      return this.z_$values.length;
   }

   add(value: T): this {
      if (!this.has(value)) {
         this.z_$values.push(value);
      }

      return this;
   }

   has(value: T): boolean {
      for (const existing_value of this.z_$values) {
         if (deep_equal(existing_value, value)) {
            return true;
         }
      }

      return false;
   }

   delete(value: T): boolean {
      for (let i = 0; i < this.z_$values.length; i++) {
         if (deep_equal(this.z_$values[i], value)) {
            this.z_$values.splice(i, 1);

            return true;
         }
      }

      return false;
   }

   clear(): void {
      this.z_$values = [];
   }

   *entries(): IterableIterator<[T, T]> {
      for (const value of this.z_$values) {
         yield [value, value];
      }
   }

   keys(): IterableIterator<T> {
      return this.values();
   }

   *values(): IterableIterator<T> {
      for (const value of this.z_$values) {
         yield value;
      }
   }

   [Symbol.iterator](): IterableIterator<T> {
      return this.values();
   }

   get [Symbol.toStringTag](): string {
      return 'DeepSet';
   }
}