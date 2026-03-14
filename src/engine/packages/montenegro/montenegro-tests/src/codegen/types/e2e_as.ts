'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/codegen/types/e2e_as.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs_to_clean: string[] = [];

export function make_test() {
   describe('as type casting', () => {
      it('should allow using "as" as a mandatory type hint for literals', async () => {
         const source = `\
import type { f32, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function get_const(): t<f32> {
   return 1.5 as t<f32>;
}
`;

         const instance = await run_aot_test(source, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.get_const()).to_be(1.5);
      });

      it('should perform explicit narrowing conversion (f64 to i32)', async () => {
         const source = `\
import type { i32, f64, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function truncate(
   val: t<f64>
): t<i32> {
   return val as t<i32>;
}
`;

         const instance = await run_aot_test(source, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.truncate(10.9)).to_be(10);
         expect(exports.truncate(-5.7)).to_be(-5);
      });

      it('should support casting to marker-wrapped types (t<f32>)', async () => {
         const source = `\
import type { f32, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function marker_cast(
   val: t<f32>
): t<f32> {
   return val as t<f32>;
}
`;

         const instance = await run_aot_test(source, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.marker_cast(3.14)).to_be_close_to(3.14, 5);
      });

      it('should handle complex mixed-type arithmetic with casts', async () => {
         const source = `\
import type { i32, f64, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function mixed_math(
   a: t<i32>,
   b: t<f64>
): t<f64> {
   return (a as t<f64>) + b;
}
`;

         const instance = await run_aot_test(source, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.mixed_math(10, 0.5)).to_be(10.5);
      });
   });
}