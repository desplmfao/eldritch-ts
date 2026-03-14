'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/builtins/montenegro/memory.ts
 */

// heap.ptr - the location of the heap
// heap.total
// heap.used
// heap.available
// heap.peak - highest amount used
// heap.block_count
// heap.fragmentation - score percentage
// heap.verify - tlsf walk, debug only
// heap.clear - resets the entire heap memory buffer :)
// heap.resize - realloc
// heap.dump - shits out the entire memory buffer somewhere - i dont know where yet
// is_on_heap
// move_to_heap

// stack.ptr - the location of the stack
// stack.base_ptr - the location of where the stack starts
// stack.limit_ptr - the location of the where the stack ends
// stack.restore - takes in a ptr and rewires the entire stack to use that for the stack
// stack.total
// stack.used
// stack.avaliable
// stack.peak
// stack.verify
// stack.swap - swaps out the stack ptr
// stack.clear
// stack.dump
// is_on_stack
// move_to_stack

import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

__wasm_memory_def(1);

let heap_pointer: t<i32> = 8;

export function __wasm_memory_check_pointer(
   ptr: t<i32>,
   size: t<i32>
): void {
   if ((ptr & 0x03) !== 0) {
      __wasm_panic(0x02);
   }

   const current_limit = __wasm_memory_size() << 16;

   if (__wasm_i32_gt_u(ptr + size, current_limit)) {
      __wasm_panic(0x02);
   }

   if (__wasm_i32_eq(__wasm_i32_load8_u(0, 0, ptr), 204)) {
      __wasm_panic(0x03);
   }
}

export function __wasm_memory_malloc(
   size: t<i32>
): t<i32> {
   const current_ptr = heap_pointer;
   const aligned_size = (size + 7) & -8;

   const next_ptr = current_ptr + aligned_size;

   const current_pages = __wasm_memory_size();
   const current_bytes = current_pages << 16;

   if (__wasm_i32_gt_u(next_ptr, current_bytes)) {
      const bytes_needed = next_ptr - current_bytes;
      const pages_needed = (bytes_needed + 65535) >>> 16;

      const result = __wasm_memory_grow(pages_needed);

      if (result === -1) {
         __wasm_unreachable();
      }
   }

   heap_pointer = next_ptr;

   return current_ptr;
}

export function __wasm_memory_free(
   ptr: t<i32>
): void {
   // nop - for now
}