'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/codegen/class/e2e_class_member_get.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs_to_clean: string[] = [];

export function make_test() {
   describe('member get', () => {
      it('should load an i32 property value from linear memory via class pointer', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Stats {
   health: t<i32> = 0;
}

@WasmExport()
export function get_health(
   instance_ptr: t<i32>
): t<i32> {
   const stats = instance_ptr as Stats;

   return stats.health;
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;
         const memory = exports.memory as WebAssembly.Memory;

         const pointer = 400;
         const view = new Int32Array(memory.buffer);
         view[pointer / 4] = 77;

         const result = exports.get_health(pointer);

         expect(result).to_be(77);
      });

      it('should load an f32 property value from linear memory', async () => {
         const source_code = `\
import type { i32, f32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Transform {
   x: t<f32> = 0.0;
}

@WasmExport()
export function get_x(
   instance_ptr: t<i32>
): t<f32> {
   const transform = instance_ptr as Transform;

   return transform.x;
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;
         const memory = exports.memory as WebAssembly.Memory;

         const pointer = 1024;
         const view = new Float32Array(memory.buffer);
         view[pointer / 4] = 3.14;

         const result = exports.get_x(pointer);

         expect(result).to_be_close_to(3.14, 5);
      });
   });
}