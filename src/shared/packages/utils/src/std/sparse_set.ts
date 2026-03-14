'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/utils/src/std/sparse_set.ts
 */

/** a data structure optimized for storing sets of integers */
export class SparseSet {
   /** tightly packed array of values */
   z_$dense: number[];
   /** maps value -> index in dense array */
   z_$sparse: Map<number, number>;
   /** current number of elements in the set */
   z_$size: number;
   /** current allocated size of dense array */
   z_$capacity: number;

   constructor(
      initial_values_or_capacity?: Iterable<number> | number | null,
      initial_capacity_if_values_provided?: number
   ) {
      let resolved_initial_capacity = 64;
      let values_to_add: Iterable<number> | null = null;

      if (typeof initial_values_or_capacity === 'number') {
         resolved_initial_capacity = initial_values_or_capacity;
      } else if (initial_values_or_capacity != null) {
         values_to_add = initial_values_or_capacity;
         resolved_initial_capacity = initial_capacity_if_values_provided ?? resolved_initial_capacity;
      }

      this.z_$capacity = Math.max(1, resolved_initial_capacity);
      this.z_$dense = new Array(this.z_$capacity);
      this.z_$sparse = new Map();
      this.z_$size = 0;

      if (values_to_add) {
         for (const value of values_to_add) {
            this.add(value);
         }
      }
   }

   /** gets the current number of elements in the set */
   get size(): number {
      return this.z_$size;
   }

   /** checks if a value exists in the set */
   has(
      value: number
   ): boolean {
      const sparse_index = this.z_$sparse.get(value);

      return sparse_index != null && sparse_index < this.z_$size && this.z_$dense[sparse_index] === value;
   }

   /** adds a value to the set */
   add(
      value: number
   ): boolean {
      if (this.has(value)) {
         return false;
      }

      if (this.z_$size >= this.z_$capacity) {
         this.z_$grow();
      }

      const index = this.z_$size;

      this.z_$dense[index] = value;
      this.z_$sparse.set(value, index);
      this.z_$size++;

      return true;
   }

   /** deletes a value from the set using swap-and-pop */
   delete(
      value: number
   ): boolean {
      const index_to_remove = this.z_$sparse.get(value);

      if (index_to_remove == null || index_to_remove >= this.z_$size || this.z_$dense[index_to_remove] !== value) {
         return false;
      }

      const last_index = this.z_$size - 1;
      const last_value = this.z_$dense[last_index]!;

      this.z_$dense[index_to_remove] = last_value;
      this.z_$sparse.set(last_value, index_to_remove);

      this.z_$sparse.delete(value);
      this.z_$size--;

      return true;
   }

   /** removes all elements from the set */
   clear(): void {
      this.z_$sparse.clear();
      this.z_$size = 0;
   }

   /**
    * returns an iterator over the values currently in the set
    *
    * iterates over the packed dense array
    */
   *values(): IterableIterator<number> {
      for (let i = 0; i < this.z_$size; i++) {
         yield this.z_$dense[i]!;
      }
   }

   keys(): IterableIterator<number> {
      return this.values();
   }

   *entries(): IterableIterator<[number, number]> {
      for (const value of this.values()) {
         yield [value, value];
      }
   }

   [Symbol.iterator](): IterableIterator<number> {
      return this.values();
   }

   /** doubles the capacity of the dense array */
   z_$grow(): void {
      this.z_$capacity *= 2;
      const old_dense = this.z_$dense;
      this.z_$dense = new Array(this.z_$capacity);

      for (let i = 0; i < this.z_$size; i++) {
         this.z_$dense[i] = old_dense[i]!;
      }

      /// #if LOGGER_HAS_TRACE
      console.debug(`grew dense array capacity to ${this.z_$capacity}`);
      /// #endif
   }
}