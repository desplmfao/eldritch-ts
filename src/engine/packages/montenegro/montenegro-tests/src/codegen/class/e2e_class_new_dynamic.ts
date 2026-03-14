'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/codegen/class/e2e_class_new_dynamic.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs_to_clean: string[] = [];

export function make_test() {
   describe('dynamic instantiation', () => {
      it('should support passing a class as an argument and calling new on it', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Base {
   val: t<i32> = 10;
}

class Child extends Base {
   override val: t<i32> = 20;
}

function factory(
   ctor: new () => Base
): t<i32> {
   const instance = new ctor();

   return instance.val;
}

@WasmExport()
export function test_static(): t<i32> {
   return factory(Base);
}

@WasmExport()
export function test_dynamic(): t<i32> {
   return factory(Child);
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.test_static()).to_be(10);
         expect(exports.test_dynamic()).to_be(20);
      });

      it('should support dynamic instantiation with constructor arguments', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Config {
   port: t<i32>;

   constructor(p: t<i32>) {
      this.port = p;
   }
}

function spawn(
   klass: new (p: t<i32>) => Config,
   //
   p: t<i32>
): t<i32> {
   const c = new klass(p);

   return c.port;
}

@WasmExport()
export function test_args(
   val: t<i32>
): t<i32> {
   return spawn(Config, val);
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.test_args(8080)).to_be(8080);
      });
   });
}