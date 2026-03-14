'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/codegen/class/e2e_class_access.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs_to_clean: string[] = [];

export function make_test() {
   describe('access enforcement', () => {
      it('should allow a class to access its own private properties', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Vault {
   private secret: t<i32> = 1337;

   @WasmExport()
   get_secret(): t<i32> {
      return this.secret;
   }
}

@WasmExport()
export function entry_test(): t<i32> {
   const v = new Vault();

   return v.get_secret();
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.entry_test()).to_be(1337);
      });

      it('should allow a subclass to access protected properties of its parent', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Base {
   protected value: t<i32> = 500;
}

class Derived extends Base {
   @WasmExport()
   get_inherited_value(): t<i32> {
      return this.value;
   }
}

@WasmExport()
export function entry_test(): t<i32> {
   const d = new Derived();

   return d.get_inherited_value();
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.entry_test()).to_be(500);
      });

      it('should throw an error when accessing a private property from an external function', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Data {
   private internal_id: t<i32> = 1;
}

@WasmExport()
export function illegal_access(
   ptr: t<i32>
): t<i32> {
   const d = ptr as Data;

   return d.internal_id;
}
`;

         await expect(run_aot_test(source_code, temp_dirs_to_clean))
            .rejects.to_throw(/property 'internal_id' is private to class 'Data'/);
      });
   });
}