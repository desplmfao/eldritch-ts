'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/codegen/function/e2e_generics.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs_to_clean: string[] = [];

export function make_test() {
   describe('generics (monomorphization)', () => {

      it('should specialize a generic function using explicit type arguments', async () => {
         const source_code = `\
import type { f32, t } from '@eldritch-engine/type-utils/guerrero/markers';

function add<T>(
   a: T,
   b: T
): T {
   return a + b;
}

@WasmExport()
export function test_explicit(
   x: t<f32>,
   y: t<f32>
): t<f32> {
   return add<t<f32>>(x, y);
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.test_explicit(1.5, 2.5)).to_be(4.0);
      });

      it('should specialize a generic function using passthrough argument types', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

function identity<T>(
   val: T
): T {
   return val;
}

@WasmExport()
export function test_passthrough(): t<i32> {
   const x: t<i32> = 1337;

   return identity(x);
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.test_passthrough()).to_be(1337);
      });

      it('should generate multiple specializations for the same template', async () => {
         const source_code = `\
import type { i32, f64, t } from '@eldritch-engine/type-utils/guerrero/markers';

function multiply<T>(
   a: T,
   b: T
): T {
   return a * b;
}

@WasmExport()
export function test_multi(): t<f64> {
   const i_res = multiply<t<i32>>(10, 2);
   const f_res = multiply<t<f64>>(1.5, 2.0);
   
   return (i_res as t<f64>) + f_res;
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.test_multi()).to_be(23.0); // (10 * 2) + (1.5 * 2.0) = 20 + 3 = 23
      });

      it('should fail compilation if the passthrough type is unknown/untyped', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

function fail_me<T>(val: T): T {
   return val;
}

@WasmExport()
export function entry(untyped_arg: any): void {
   fail_me(untyped_arg);
}
`;

         await expect(run_aot_test(source_code, temp_dirs_to_clean))
            .rejects.to_throw(/explicit usage of 'any' or 'unknown' is forbidden/);
      });

      it('should handle complex multiple type parameters', async () => {
         const source_code = `\
import type { i32, f32, t } from '@eldritch-engine/type-utils/guerrero/markers';

function pick_first<A, B>(
   a: A,
   b: B
): A {
   return a;
}

@WasmExport()
export function test_multiple(): t<i32> {
   const val_a: t<i32> = 500;
   const val_b: t<f32> = 1.23;

   return pick_first(val_a, val_b);
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.test_multiple()).to_be(500);
      });
   });
}