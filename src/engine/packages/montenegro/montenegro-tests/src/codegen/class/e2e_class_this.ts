'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/codegen/class/e2e_class_this.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs_to_clean: string[] = [];

export function make_test() {
   describe('this context', () => {
      it('should correctly use the "this" keyword inside class methods to access properties', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Counter {
   count: t<i32> = 0;

   @WasmExport()
   increment(): void {
      this.count = this.count + 1;
   }

   @WasmExport()
   get_count(): t<i32> {
      return this.count;
   }
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;
         const memory = exports.memory as WebAssembly.Memory;

         const pointer = 2048;
         const view = new Int32Array(memory.buffer);
         view[pointer / 4] = 10;

         exports.Counter_increment(pointer);
         exports.Counter_increment(pointer);

         const final_count = exports.Counter_get_count(pointer);

         expect(final_count).to_be(12);
         expect(view[pointer / 4]).to_be(12);
      });
   });
}