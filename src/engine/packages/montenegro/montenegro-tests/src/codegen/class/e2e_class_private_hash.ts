'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/codegen/class/e2e_class_private_hash.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs_to_clean: string[] = [];

export function make_test() {
   describe('private fields (#)', () => {
      it('should treat # fields as private and allow internal access', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class SecureObj {
   #key: t<i32> = 88;

   @WasmExport()
   get_key(): t<i32> {
      return this.#key;
   }
}

@WasmExport()
export function entry_test(): t<i32> {
   const s = new SecureObj();

   return s.get_key();
}
`;
         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;
         expect(exports.entry_test()).to_be(88);
      });

      it('should throw an error for external access to # private fields', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Hidden {
   #secret: t<i32> = 5;
}

@WasmExport()
export function peek(ptr: t<i32>): t<i32> {
   const h = ptr as Hidden;

   return h.#secret;
}
`;

         await expect(run_aot_test(source_code, temp_dirs_to_clean))
            .rejects.to_throw(/property '#secret' is private/);
      });
   });
}