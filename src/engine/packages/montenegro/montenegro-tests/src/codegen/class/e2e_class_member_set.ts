'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/codegen/class/e2e_class_member_set.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs_to_clean: string[] = [];

export function make_test() {
   describe('member set', () => {
      it('should store an i32 value into linear memory via class pointer assignment', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Data {
   val: t<i32> = 0;
}

@WasmExport()
export function set_val(
   instance_ptr: t<i32>,
   new_val: t<i32>
): void {
   const data = instance_ptr as Data;

   data.val = new_val;
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;
         const memory = exports.memory as WebAssembly.Memory;

         const pointer = 800;
         exports.set_val(pointer, 123456);

         const view = new Int32Array(memory.buffer);
         const stored_value = view[pointer / 4];

         expect(stored_value).to_be(123456);
      });
   });
}