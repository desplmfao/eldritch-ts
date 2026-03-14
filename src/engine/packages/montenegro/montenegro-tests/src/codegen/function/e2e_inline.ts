'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/codegen/function/e2e_inline.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs_to_clean: string[] = [];

export function make_test() {
   describe('@Inline', () => {
      it('should inline a function containing branching and verify call elimination', async () => {
         const source_code = `
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Inline()
export function compute_logic(val: t<i32>): t<i32> {
   if (val > 10) {
      return 100;
   }

   return 200;
}

@WasmExport()
export function entry_test(v: t<i32>): t<i32> {
   return compute_logic(v);
}
`;

         const result = await run_aot_test(source_code, temp_dirs_to_clean);
         const wasm_bytes = JSON.parse(result.wasm_bytes) as number[];

         let call_count = 0;

         for (let i = 0; i < wasm_bytes.length; i++) {
            if (wasm_bytes[i] === 0x10) {
               call_count++;
            }
         }

         expect(call_count).to_be(0, 'should have 0 call instructions in the resulting bytecode');

         const exports = result.wasm.exports as any;
         expect(exports.entry_test(15)).to_be(100);
         expect(exports.entry_test(5)).to_be(200);
      });
   });
}