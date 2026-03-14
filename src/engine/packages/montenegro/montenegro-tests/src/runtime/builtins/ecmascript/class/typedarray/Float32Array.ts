'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/runtime/builtins/ecmascript/class/typedarray/Float32Array.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs: string[] = [];

export function make_test() {
   describe('Float32Array', () => {
      it('should handle single precision floats', async () => {
         const source = `\
import type { i32, f32, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_floats(): f32 {
   const arr = new Float32Array();

   arr.length = 5;
   arr.z_$data_ptr = __wasm_memory_malloc(20);
   
   arr.set(0, 1.23 as t<f32>);
   arr.fill(2.0 as t<f32>, 1, 5);
   
   return arr.get(0) + arr.get(4);
}
`;

         const result = await run_aot_test(source, temp_dirs);
         const exports = result.wasm.exports as any;

         expect(exports.test_floats()).to_be_close_to(3.23, 5);
      });
   });
}