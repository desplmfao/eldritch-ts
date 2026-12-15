import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs_to_clean: string[] = [];

export function make_test() {
   describe('setters', () => {
      it('should invoke a setter to modify internal state', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Container {
   #z_$data: t<i32> = 0;

   @WasmExport()
   set data(v: t<i32>) {
      this.#z_$data = v + 1;
   }

   @WasmExport()
   get data(): t<i32> {
      return this.#z_$data;
   }
}

@WasmExport()
export function test_setter(val: t<i32>): t<i32> {
   const c = new Container();

   c.data = val;

   return c.data;
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.test_setter(10)).to_be(11);
      });

      it('should throw error when writing to a getter-only property', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class ReadOnly {
   get val(): t<i32> {
      return 0;
   }
    
   @WasmExport()
   fail(): void {
      this.val = 5;
   }
}
`;

         await expect(run_aot_test(source_code, temp_dirs_to_clean))
            .rejects.to_throw(/cannot assign to property 'val' because it has no setter/);
      });
   });
}