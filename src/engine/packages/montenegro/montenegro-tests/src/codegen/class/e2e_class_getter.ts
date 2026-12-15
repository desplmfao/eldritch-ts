import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs_to_clean: string[] = [];

export function make_test() {
   describe('getters', () => {
      it('should invoke a getter and return the computed value', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Calculator {
   #factor: t<i32> = 10;

   @WasmExport()
   get value(): t<i32> {
      return this.#factor * 2;
   }
}

@WasmExport()
export function test_getter(): t<i32> {
   const c = new Calculator();

   return c.value;
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.test_getter()).to_be(20);
      });

      it('should correctly handle inherited getters', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Base {
   @WasmExport()
   get base_val(): t<i32> {
      return 100;
   }
}

class Derived extends Base {
   @WasmExport()
   get child_val(): t<i32> {
      return 200;
   }
}

@WasmExport()
export function test_inheritance(): t<i32> {
   const d = new Derived();

   return d.base_val + d.child_val;
}
`;
         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.test_inheritance()).to_be(300);
      });
   });
}