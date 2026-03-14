'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/builtins/ecmascript/class/Math.ts
 */

import type { i32, f32, f64, t } from '@eldritch-engine/type-utils/guerrero/markers';

import { Inline } from '@eldritch-engine/type-utils/montenegro/decorators';

// TODO: generics for f64, and f32
export class Math {
   @Inline()
   static readonly E: t<f64> = 2.718281828459045;

   @Inline()
   static readonly LN10: t<f64> = 2.302585092994046;

   @Inline()
   static readonly LN2: t<f64> = 0.6931471805599453;

   @Inline()
   static readonly LOG10E: t<f64> = 0.4342944819032518;

   @Inline()
   static readonly LOG2E: t<f64> = 1.4426950408889634;

   @Inline()
   static readonly PI: t<f64> = 3.141592653589793;

   @Inline()
   static readonly SQRT1_2: t<f64> = 0.7071067811865476;

   @Inline()
   static readonly SQRT2: t<f64> = 1.4142135623730951;

   @Inline()
   static z_$seed: t<f64> = 987654321.0;

   static abs(x: t<f64>): t<f64> {
      return __wasm_abs<t<f64>>(x);
   }

   static acos(x: t<f64>): t<f64> {
      return Math.atan2(Math.sqrt(1.0 - x * x), x);
   }

   static acosh(x: t<f64>): t<f64> {
      return Math.log(x + Math.sqrt(x * x - 1.0));
   }

   static asin(x: t<f64>): t<f64> {
      return Math.atan2(x, Math.sqrt(1.0 - x * x));
   }

   static asinh(x: t<f64>): t<f64> {
      return Math.log(x + Math.sqrt(x * x + 1.0));
   }

   static atan(x: t<f64>): t<f64> {
      const x2 = x * x;

      return x * (1.0 + 0.4324324324 * x2) / (1.0 + 0.7657657658 * x2 + 0.0585585586 * x2 * x2);
   }

   static atanh(x: t<f64>): t<f64> {
      return 0.5 * Math.log((1.0 + x) / (1.0 - x));
   }

   static atan2(y: t<f64>, x: t<f64>): t<f64> {
      if (x > 0.0) {
         return Math.atan(y / x);
      }

      if (x < 0.0 && y >= 0.0) {
         return Math.atan(y / x) + Math.PI;
      }

      if (x < 0.0 && y < 0.0) {
         return Math.atan(y / x) - Math.PI;
      }

      if (x === 0.0 && y > 0.0) {
         return Math.PI / 2.0;
      }

      if (x === 0.0 && y < 0.0) {
         return -Math.PI / 2.0;
      }

      return 0.0;
   }

   static cbrt(x: t<f64>): t<f64> {
      if (x === 0.0) {
         return 0.0;
      }

      const neg = x < 0.0;
      const res = Math.pow(Math.abs(x), 1.0 / 3.0);

      return neg ? -res : res;
   }

   static ceil(x: t<f64>): t<f64> {
      return __wasm_ceil<t<f64>>(x);
   }

   static clz32(x: t<i32>): t<i32> {
      return __wasm_clz<t<i32>>(x);
   }

   static cos(x: t<f64>): t<f64> {
      return Math.sin(x + Math.PI / 2.0);
   }

   static cosh(x: t<f64>): t<f64> {
      const e = Math.exp(x);

      return (e + 1.0 / e) / 2.0;
   }

   static exp(x: t<f64>): t<f64> {
      let res: t<f64> = 1.0;
      let term: t<f64> = 1.0;

      for (let i: t<i32> = 1; i < 15; i++) {
         term = term * x / (i as t<f64>);
         res = res + term;
      }

      return res;
   }

   static expm1(x: t<f64>): t<f64> {
      return Math.exp(x) - 1.0;
   }

   static floor(x: t<f64>): t<f64> {
      return __wasm_floor<t<f64>>(x);
   }

   static fround(x: t<f64>): t<f64> {
      return (x as t<f32>) as t<f64>;
   }

   static hypot(x: t<f64>, y: t<f64>): t<f64> {
      return Math.sqrt(x * x + y * y);
   }

   static imul(a: t<i32>, b: t<i32>): t<i32> {
      return __wasm_i32_mul(a, b);
   }

   static log(x: t<f64>): t<f64> {
      if (x <= 0.0) {
         return 0.0 / 0.0;
      }

      let res: t<f64> = x > 1.0 ? 1.0 : -1.0;

      for (let i: t<i32> = 0; i < 10; i++) {
         const exp_res = Math.exp(res);

         res = res + 2.0 * (x - exp_res) / (x + exp_res);
      }

      return res;
   }

   static log1p(x: t<f64>): t<f64> {
      return Math.log(1.0 + x);
   }

   static log10(x: t<f64>): t<f64> {
      return Math.log(x) / Math.LN10;
   }

   static log2(x: t<f64>): t<f64> {
      return Math.log(x) / Math.LN2;
   }

   static max(a: t<f64>, b: t<f64>): t<f64> {
      return __wasm_max<t<f64>>(a, b);
   }

   static min(a: t<f64>, b: t<f64>): t<f64> {
      return __wasm_min<t<f64>>(a, b);
   }

   static pow(base: t<f64>, exponent: t<f64>): t<f64> {
      if (base === 0.0) {
         return 0.0;
      }

      if (exponent === 0.0) {
         return 1.0;
      }

      return Math.exp(exponent * Math.log(base));
   }

   static random(): t<f64> {
      const a: t<f64> = 1664525.0;
      const c: t<f64> = 1013904223.0;
      const m: t<f64> = 4294967296.0;

      Math.z_$seed = __wasm_f64_add(__wasm_f64_mul(a, Math.z_$seed), c);
      Math.z_$seed = Math.z_$seed - Math.floor(Math.z_$seed / m) * m;

      return Math.z_$seed / m;
   }

   static round(x: t<f64>): t<f64> {
      if (x < 0.0) {
         const t = __wasm_trunc<t<f64>>(x - 0.5);

         if (t === (x - 0.5)) {
            return __wasm_ceil<t<f64>>(x);
         }

         return t;
      }

      return __wasm_floor<t<f64>>(x + 0.5);
   }

   static sign(x: t<f64>): t<f64> {
      if (x > 0.0) {
         return 1.0;
      }

      if (x < 0.0) {
         return -1.0;
      }

      return x;
   }

   static sin(x: t<f64>): t<f64> {
      let val = x - Math.floor((x + Math.PI) / (2.0 * Math.PI)) * (2.0 * Math.PI);

      const pi = Math.PI;
      const x_abs = Math.abs(val);
      const res = (16.0 * x_abs * (pi - x_abs)) / (5.0 * pi * pi - 4.0 * x_abs * (pi - x_abs));

      return val < 0.0 ? -res : res;
   }

   static sinh(x: t<f64>): t<f64> {
      const e = Math.exp(x);

      return (e - 1.0 / e) / 2.0;
   }

   static sqrt(x: t<f64>): t<f64> {
      return __wasm_sqrt<t<f64>>(x);
   }

   static tan(x: t<f64>): t<f64> {
      return Math.sin(x) / Math.cos(x);
   }

   static tanh(x: t<f64>): t<f64> {
      const e2 = Math.exp(2.0 * x);

      return (e2 - 1.0) / (e2 + 1.0);
   }

   static trunc(x: t<f64>): t<f64> {
      return __wasm_trunc<t<f64>>(x);
   }
}