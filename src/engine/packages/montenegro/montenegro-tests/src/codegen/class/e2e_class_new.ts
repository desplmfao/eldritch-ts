'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/codegen/class/e2e_class_new.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs_to_clean: string[] = [];

export function make_test() {
   describe('instantiation (not guerrero)', () => {
      it('should instantiate a class and call its methods', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Point {
   @WasmExport()
   get_val(): t<i32> {
      return 42;
   }
}

@WasmExport()
export function create_and_get(): t<i32> {
   const p = new Point();

   return p.get_val();
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         const result = exports.create_and_get();
         expect(result).to_be(42);
      });

      it('should instantiate a class with constructor arguments and persistent state (temporary manually mapped)', async () => {
         const source_code = `\
import type { f32, i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

// note: this is required for stuff that isnt guerrero
class Vector {
   constructor(
      x: t<f32>,
      y: t<f32>
   ) {
      __wasm_f32_store(0, 0, this as unknown as t<i32>, x);
      __wasm_f32_store(0, 4, this as unknown as t<i32>, y);
   }

   @WasmExport()
   get_x(): t<f32> {
      return __wasm_f32_load(0, 0, this as unknown as t<i32>);
   }
}

@WasmExport()
export function create_vector(
   x: t<f32>,
   y: t<f32>
): t<f32> {
   const v = new Vector(x, y);

   return v.get_x();
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         const result = exports.create_vector(1.5, 2.5);
         expect(result).to_be_close_to(1.5, 5);
      });
   });
}