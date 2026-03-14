'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/codegen/class/e2e_class_generics.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs: string[] = [];

export function make_test() {
   describe('generic classes (monomorphization)', () => {
      it('should specialize a generic class with a single type parameter', async () => {
         const source = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Box<T> {
   value: T;

   constructor(v: T) {
      this.value = v;
   }

   get_value(): T {
      return this.value;
   }
}

@WasmExport()
export function test_generic_i32(input: t<i32>): t<i32> {
   const b = new Box<t<i32>>(input);

   return b.get_value();
}
`;

         const instance = await run_aot_test(source, temp_dirs);
         const exports = instance.wasm.exports as any;

         expect(exports.test_generic_i32(42)).to_be(42);
         expect(exports.test_generic_i32(-10)).to_be(-10);
      });

      it('should generate multiple independent specializations from the same template', async () => {
         const source = `\
import type { i32, f32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Pair<T> {
   first: T;
   second: T;

   constructor(a: T, b: T) {
      this.first = a;
      this.second = b;
   }

   sum(): T {
      return this.first + this.second;
   }
}

@WasmExport()
export function test_i32(): t<i32> {
   const p = new Pair<t<i32>>(10, 20);

   return p.sum();
}

@WasmExport()
export function test_f32(): t<f32> {
   const p = new Pair<t<f32>>(1.5, 2.5);

   return p.sum();
}
`;

         const instance = await run_aot_test(source, temp_dirs);
         const exports = instance.wasm.exports as any;

         expect(exports.test_i32()).to_be(30);
         expect(exports.test_f32()).to_be_close_to(4.0, 5);
      });

      it('should handle generic methods and field initializers', async () => {
         const source = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Cell<T> {
   data: T;
   version: t<i32> = 1;

   constructor(initial: T) {
      this.data = initial;
   }

   update(new_val: T): void {
      this.data = new_val;
      this.version = this.version + 1;
   }
}

@WasmExport()
export function test_logic(): t<i32> {
   const c = new Cell<t<i32>>(100);

   c.update(200);

   return c.data + c.version;
}
`;

         const instance = await run_aot_test(source, temp_dirs);
         const exports = instance.wasm.exports as any;

         expect(exports.test_logic()).to_be(202);
      });

      it('should correctly handle nested generic specializations', async () => {
         const source = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Wrapper<T> {
   inner: T;

   constructor(val: T) {
      this.inner = val;
   }
}

class DeepBox<T> {
   container: Wrapper<T>;

   constructor(val: T) {
      this.container = new Wrapper<T>(val);
   }
}

@WasmExport()
export function test_nested(): t<i32> {
   const db = new DeepBox<t<i32>>(999);

   return db.container.inner;
}
`;

         const instance = await run_aot_test(source, temp_dirs);
         const exports = instance.wasm.exports as any;

         expect(exports.test_nested()).to_be(999);
      });
   });
}