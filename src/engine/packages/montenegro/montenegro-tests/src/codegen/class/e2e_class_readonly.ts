'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/codegen/class/e2e_class_readonly.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs_to_clean: string[] = [];

export function make_test() {
   describe('readonly enforcement', () => {
      it('should allow writing to readonly properties inside the constructor', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Immutable {
   readonly id: t<i32>;

   constructor(
      initial_id: t<i32>
   ) {
      this.id = initial_id;
   }

   @WasmExport()
   get_id(): t<i32> {
      return this.id;
   }
}

@WasmExport()
export function test_ctor(): t<i32> {
   const obj = new Immutable(99);

   return obj.get_id();
}
`;
         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.test_ctor()).to_be(99);
      });

      it('should throw an error when writing to a readonly property in a standard method', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Forbidden {
   readonly locked: t<i32> = 0;

   @WasmExport()
   try_write(): void {
      this.locked = 1;
   }
}
`;
         await expect(run_aot_test(source_code, temp_dirs_to_clean))
            .rejects.to_throw(/cannot assign to readonly property\/variable 'locked' outside of constructor/);
      });
   });
}