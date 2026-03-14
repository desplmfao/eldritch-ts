'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/runtime/builtins/ecmascript/class/typedarray/BigInt64Array.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs: string[] = [];

export function make_test() {
   describe('BigInt64Array', () => {
      it('should perform basic arithmetic and boundary checks', async () => {
         const source = `\
import type { i32, i64, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_logic(): i64 {
   const arr = new BigInt64Array();

   arr.length = 4;
   arr.z_$data_ptr = __wasm_memory_malloc(32);
   
   arr.set(0, 9223372036854775807n);
   arr.set(1, -9223372036854775808n);
   
   arr.fill(42n, 2, 4);
   
   return arr.get(0) + arr.get(1) + arr.get(2);
}

@WasmExport()
export function test_subarray(): i32 {
   const arr = new BigInt64Array();

   arr.length = 10;
   arr.z_$data_ptr = __wasm_memory_malloc(80);
   
   const sub = arr.subarray(2, 5);

   return sub.length;
}
`;

         const result = await run_aot_test(source, temp_dirs);
         const exports = result.wasm.exports as any;

         expect(exports.test_logic()).to_be(41n); // (2^63 - 1) + (-2^63) + 42 = -1 + 42 = 41
         expect(exports.test_subarray()).to_be(3);
      });
   });
}