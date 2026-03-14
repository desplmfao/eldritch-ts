'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/codegen/expressions/e2e_optional_chaining.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs: string[] = [];

export function make_test() {
   describe('optional chaining', () => {
      it('should short-circuit ?. and return 0 for null pointers with optional fields without defaults', async () => {
         const source = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Node {
   val?: t<i32>;
}

@WasmExport()
export function test_chain(ptr: t<i32>): t<i32> {
   const node = ptr as Node;

   return node?.val;
}
`;

         const instance = await run_aot_test(source, temp_dirs);
         const exports = instance.wasm.exports as any;

         expect(exports.test_chain(4)).to_be(0);
      });

      it('should return the actual value for a optional chain if the base is valid', async () => {
         const source = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Settings {
   volume?: t<i32> = 777;
}

@WasmExport()
export function test_valid(ptr: t<i32>): t<i32> {
   const s = ptr as Settings;

   s.volume = 123;

   return s?.volume;
}
`;

         const instance = await run_aot_test(source, temp_dirs);
         const exports = instance.wasm.exports as any;

         expect(exports.test_valid(4)).to_be(123);
      });

      it('should return the class-defined default value when the base is valid', async () => {
         const source = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class UserConfig {
   timeout?: t<i32> = 5000;
}

@WasmExport()
export function test_default_return(): t<i32> {
   const config = new UserConfig();

   return config?.timeout;
}
`;

         const instance = await run_aot_test(source, temp_dirs);
         const exports = instance.wasm.exports as any;

         expect(exports.test_default_return()).to_be(5000);
      });

      it('should handle nested optional chaining a?.b?.c', async () => {
         const source = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Inner {
   data: t<i32> = 55;
}

class Outer {
   child?: t<Inner>;
}

@WasmExport()
export function test_nested_chain(ptr: t<i32>): t<i32> {
   const obj = ptr as Outer;

   return obj?.child?.data;
}
`;

         const instance = await run_aot_test(source, temp_dirs);
         const exports = instance.wasm.exports as any;

         expect(exports.test_nested_chain(4)).to_be(0);
      });
   });
}