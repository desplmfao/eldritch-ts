'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/runtime/builtins/ecmascript/class/Math.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';
import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs: string[] = [];

export function make_test() {
   describe('Math', () => {
      it('should verify mathematical constants', async () => {
         const source = `\
import type { f64, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_constants(): f64 {
   if (
      Math.PI < 3.14
      || Math.PI > 3.15
   ) {
      return 1.0;
   }

   if (
      Math.E < 2.71
      || Math.E > 2.72
   ) {
      return 2.0;
   }

   return 0.0;
}
`;

         const result = await run_aot_test(source, temp_dirs);
         const exports = result.wasm.exports as any;

         expect(exports.test_constants()).to_be(0.0);
      });

      it('should perform basic operations (abs, sqrt, min, max)', async () => {
         const source = `\
import type { f64, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_basic(): f64 {
   const a = Math.abs(-10.5);
   const b = Math.sqrt(16.0);
   const c = Math.min(1.0, 2.0);
   const d = Math.max(1.0, 2.0);
   
   return a + b + c + d;
}
`;

         const result = await run_aot_test(source, temp_dirs);
         const exports = result.wasm.exports as any;

         expect(exports.test_basic()).to_be(17.5);
      });

      it('should correctly handle rounding logic (floor, ceil, trunc, round)', async () => {
         const source = `\
import type { f64, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_rounding(): f64 {
   const f = Math.floor(1.9);
   const c = Math.ceil(1.1);
   const t = Math.trunc(-1.9);
   const r1 = Math.round(0.5);
   const r2 = Math.round(-0.5);
   const r3 = Math.round(-0.6);
   
   return f + c + t + r1 + r2 + r3;
}
`;

         const result = await run_aot_test(source, temp_dirs);
         const exports = result.wasm.exports as any;

         expect(exports.test_rounding()).to_be(2.0);
      });

      it('should verify trigonometric approximations (sin, cos)', async () => {
         const source = `\
import type { f64, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_trig(): f64 {
   const s = Math.sin(Math.PI / 2.0);
   const c = Math.cos(0.0);
   
   return s + c;
}
`;

         const result = await run_aot_test(source, temp_dirs);
         const exports = result.wasm.exports as any;

         expect(exports.test_trig()).to_be_close_to(2.0, 2);
      });

      it('should verify power and logarithmic functions', async () => {
         const source = `\
import type { f64, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_pow_log(): f64 {
   const p = Math.pow(2.0, 3.0);
   const l = Math.log(Math.E);
   
   return p + l;
}
`;

         const result = await run_aot_test(source, temp_dirs);
         const exports = result.wasm.exports as any;

         expect(exports.test_pow_log()).to_be_close_to(9.0, 2);
      });

      it('should verify sign and fround', async () => {
         const source = `\
import type { f64, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_misc(): f64 {
   const s1 = Math.sign(50.0);
   const s2 = Math.sign(-50.0);
   const s3 = Math.sign(0.0);
   
   const fr = Math.fround(1.337);
   
   return s1 + s2 + s3 + fr;
}
`;

         const result = await run_aot_test(source, temp_dirs);
         const exports = result.wasm.exports as any;

         expect(exports.test_misc()).to_be_close_to(1.337, 5);
      });

      it('should verify prng sequence changes state', async () => {
         const source = `\
import type { f64, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_random(): f64 {
   const r1 = Math.random();
   const r2 = Math.random();
   
   if (r1 == r2) {
      return -1.0;
   }

   if (
      r1 < 0.0
      || r1 > 1.0
   ) {
      return -2.0;
   }

   if (
      r2 < 0.0
      || r2 > 1.0
   ) {
      return -3.0;
   }
   
   return 0.0;
}
`;

         const result = await run_aot_test(source, temp_dirs);
         const exports = result.wasm.exports as any;

         expect(exports.test_random()).to_be(0.0);
      });
   });
}