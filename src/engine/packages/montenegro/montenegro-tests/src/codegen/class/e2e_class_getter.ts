'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/codegen/class/e2e_class_getter.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs_to_clean: string[] = [];

export function make_test() {
   describe('getters', () => {
      it('should invoke a getter and return the computed value', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Calculator {
   #factor: t<i32> = 10;

   @WasmExport()
   get value(): t<i32> {
      return this.#factor * 2;
   }
}

@WasmExport()
export function test_getter(): t<i32> {
   const c = new Calculator();

   return c.value;
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.test_getter()).to_be(20);
      });

      it('should correctly handle inherited getters', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Base {
   @WasmExport()
   get base_val(): t<i32> {
      return 100;
   }
}

class Derived extends Base {
   @WasmExport()
   get child_val(): t<i32> {
      return 200;
   }
}

@WasmExport()
export function test_inheritance(): t<i32> {
   const d = new Derived();

   return d.base_val + d.child_val;
}
`;
         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.test_inheritance()).to_be(300);
      });
   });
}