'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/utils/src/std/collections/priority_queue.ts
 */

export interface PriorityQueueNode<T> {
   priority: number;
   value: T;
}

export class PriorityQueue<T> {
   z_$heap: PriorityQueueNode<T>[] = [];

   get size(): number {
      return this.z_$heap.length;
   }

   enqueue(value: T, priority: number): void {
      this.z_$heap.push({
         value,
         priority
      });

      this.z_$bubble_up(this.z_$heap.length - 1);
   }

   dequeue(): T | undefined {
      if (this.size === 0) {
         return;
      }

      this.z_$swap(0, this.size - 1);
      const { value } = this.z_$heap.pop()!;

      if (this.size > 0) {
         this.z_$sink_down(0);
      }

      return value;
   }

   peek(): T | undefined {
      return this.z_$heap[0]?.value;
   }

   z_$bubble_up(index: number): void {
      while (index > 0) {
         const parent_index = Math.floor((index - 1) / 2);

         if (this.z_$heap[parent_index]!.priority <= this.z_$heap[index]!.priority) {
            break;
         }

         this.z_$swap(index, parent_index);

         index = parent_index;
      }
   }

   z_$sink_down(index: number): void {
      while (true) {
         let smallest = index;

         const left = 2 * index + 1;
         const right = 2 * index + 2;

         if (
            left < this.size
            && this.z_$heap[left]!.priority < this.z_$heap[smallest]!.priority
         ) {
            smallest = left;
         }

         if (
            right < this.size
            && this.z_$heap[right]!.priority < this.z_$heap[smallest]!.priority
         ) {
            smallest = right;
         }

         if (smallest === index) break;
         this.z_$swap(index, smallest);
         index = smallest;
      }
   }

   z_$swap(i: number, j: number): void {
      [this.z_$heap[i], this.z_$heap[j]] = [this.z_$heap[j]!, this.z_$heap[i]!];
   }
}