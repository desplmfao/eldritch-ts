'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/codegen/function/e2e_funcref.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';
import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs_to_clean: string[] = [];

export function make_test() {
   describe('funcref', () => {
      it('should pass a function pointer and invoke it with arguments', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

function increment(
   val: t<i32>
): t<i32> {
   return val + 1;
}

function decrement(
   val: t<i32>
): t<i32> {
   return val - 1;
}

@WasmExport()
export function apply_op(
   op: (v: t<i32>) => t<i32>,
   input: t<i32>
): t<i32> {
   return op(input);
}

@WasmExport()
export function test_increment(
   val: t<i32>
): t<i32> {
   return apply_op(increment, val);
}

@WasmExport()
export function test_decrement(
   val: t<i32>
): t<i32> {
   return apply_op(decrement, val);
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.test_increment(10)).to_be(11);
         expect(exports.test_decrement(10)).to_be(9);
      });

      it('should support storing function pointers in variables', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

function internal_logic(): t<i32> {
   return 42;
}

@WasmExport()
export function test_variable_ptr(): t<i32> {
   const my_ptr = internal_logic;
   
   return my_ptr();
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.test_variable_ptr()).to_be(42);
      });
   });
}