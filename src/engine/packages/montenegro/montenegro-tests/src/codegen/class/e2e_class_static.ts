'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/codegen/class/e2e_class_static.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs_to_clean: string[] = [];

export function make_test() {
   describe('static properties', () => {
      it('should map static primitives to wasm globals and support retrieval', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Shared {
   static count: t<i32> = 100;

   @WasmExport()
   static get_global_count(): t<i32> {
      return Shared.count;
   }
}
`;
         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.Shared_get_global_count()).to_be(100);
      });

      it('should allow updating a mutable static property', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Counter {
   static value: t<i32> = 0;

   @WasmExport()
   static increment(): void {
      Counter.value = Counter.value + 1;
   }

   @WasmExport()
   static get_value(): t<i32> {
      return Counter.value;
   }
}
`;
         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         exports.Counter_increment();
         exports.Counter_increment();

         expect(exports.Counter_get_value()).to_be(2);
      });

      it('should throw an error when assigning to a readonly static property', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Constants {
   static readonly VERSION: t<i32> = 10;

   @WasmExport()
   static attempt_overwrite(): void {
      Constants.VERSION = 11;
   }
}
`;
         await expect(run_aot_test(source_code, temp_dirs_to_clean))
            .rejects.to_throw(/cannot assign to readonly property\/variable 'VERSION' on class 'Constants'/);
      });
   });
}