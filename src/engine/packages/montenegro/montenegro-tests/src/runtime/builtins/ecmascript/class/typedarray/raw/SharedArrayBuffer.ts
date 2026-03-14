'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/runtime/builtins/ecmascript/class/typedarray/raw/SharedArrayBuffer.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs: string[] = [];

export function make_test() {
   describe('SharedArrayBuffer', () => {
      it('should verify grow and slice', async () => {
         const source = `\
import type { u32, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_shared(): u32 {
   const buf = new SharedArrayBuffer(1024);

   if (buf.byteLength != 1024) {
      return 1;
   }
   
   buf.grow(2048);

   if (buf.byteLength != 2048) {
      return 2;
   }
   
   const slice = buf.slice(0, 512);

   if (slice.byteLength != 512) {
      return 3;
   }
   
   return 0;
}
`;

         const result = await run_aot_test(source, temp_dirs);
         const exports = result.wasm.exports as any;

         expect(exports.test_shared()).to_be(0);
      });
   });
}