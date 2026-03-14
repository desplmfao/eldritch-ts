'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/runtime/builtins/montenegro/safety.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs: string[] = [];

export function make_test() {
   describe('safety builtins', () => {
      it('should treat assume() as a nop that does not disturb the stack', async () => {
         const source = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_assume(val: t<i32>): t<i32> {
   const result = val + 10;
   
   assume(result > 0);
   
   return result;
}
`;

         const instance = await run_aot_test(source, temp_dirs);
         const exports = instance.wasm.exports as any;

         expect(exports.test_assume(5)).to_be(15);
         expect(exports.test_assume(-20)).to_be(-10);
      });

      it('should verify likely() returns the boolean value passed to it', async () => {
         const source = `\
import type { bool, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_likely(
   cond: t<bool>
): t<bool> {
   return likely(cond);
}
`;

         const instance = await run_aot_test(source, temp_dirs);
         const exports = instance.wasm.exports as any;

         expect(exports.test_likely(1)).to_be(1);
         expect(exports.test_likely(0)).to_be(0);
      });

      it('should verify unlikely() returns the boolean value passed to it', async () => {
         const source = `\
import type { bool, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_unlikely(
   cond: t<bool>
): t<bool> {
   return unlikely(cond);
}
`;

         const instance = await run_aot_test(source, temp_dirs);
         const exports = instance.wasm.exports as any;

         expect(exports.test_unlikely(1)).to_be(1);
         expect(exports.test_unlikely(0)).to_be(0);
      });

      it('should handle nested expressions inside safety hints', async () => {
         const source = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_nested(
   a: t<i32>,
   b: t<i32>
): t<i32> {
   if (likely(a > b)) {
      return 1;
   }
   
   assume(a != b);
   
   return 0;
}
`;

         const instance = await run_aot_test(source, temp_dirs);
         const exports = instance.wasm.exports as any;

         expect(exports.test_nested(10, 5)).to_be(1);
         expect(exports.test_nested(5, 10)).to_be(0);
      });
   });
}