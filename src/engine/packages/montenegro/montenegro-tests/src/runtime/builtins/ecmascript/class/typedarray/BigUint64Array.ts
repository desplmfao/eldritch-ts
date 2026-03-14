'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/runtime/builtins/ecmascript/class/typedarray/BigUint64Array.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs: string[] = [];

export function make_test() {
   describe('BigUint64Array', () => {
      it('should manage 64-bit unsigned data', async () => {
         const source = `\
import type { i32, u64, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_ops(): u64 {
   const arr = new BigUint64Array();

   arr.length = 2;
   arr.z_$data_ptr = __wasm_memory_malloc(16);
   
   arr.set(0, 18446744073709551615n);
   arr.set(1, 100n);
   
   return arr.get(0);
}
`;

         const result = await run_aot_test(source, temp_dirs);
         const exports = result.wasm.exports as any;

         const val = BigInt.asUintN(64, exports.test_ops());

         expect(val).to_be(18446744073709551615n);
      });
   });
}