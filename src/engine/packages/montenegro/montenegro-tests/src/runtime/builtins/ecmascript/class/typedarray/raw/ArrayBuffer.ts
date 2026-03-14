'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/runtime/builtins/ecmascript/class/typedarray/raw/ArrayBuffer.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs: string[] = [];

export function make_test() {
   describe('ArrayBuffer', () => {
      it('should verify allocation, resizing, and transfer', async () => {
         const source = `\
import type { u32, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_buffer(): u32 {
   const buf = new ArrayBuffer(100);

   if (buf.byteLength !== 100) {
      return 1;
   }
   
   buf.resize(200);

   if (buf.byteLength !== 200) {
      return 2;
   }
   
   const buf2 = buf.transfer(300);

   if (buf2.byteLength !== 300) {
      return 3;
   }

   if (buf.byteLength !== 0) {   
      return 4;
   }
   
   return 0;
}
`;

         const result = await run_aot_test(source, temp_dirs);
         const exports = result.wasm.exports as any;

         expect(exports.test_buffer()).to_be(0);
      });
   });
}