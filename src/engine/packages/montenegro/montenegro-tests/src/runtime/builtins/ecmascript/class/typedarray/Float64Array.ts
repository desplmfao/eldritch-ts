import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs: string[] = [];

export function make_test() {
   describe('Float64Array', () => {
      it('should handle double precision floats', async () => {
         const source = `\
import type { i32, f64, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_doubles(): f64 {
   const arr = new Float64Array();

   arr.length = 2;
   arr.z_$data_ptr = __wasm_memory_malloc(16);
   
   arr.set(0, 3.141592653589793);
   arr.set(1, 1.0);
   
   return arr.get(0);
}
`;

         const result = await run_aot_test(source, temp_dirs);
         const exports = result.wasm.exports as any;

         expect(exports.test_doubles()).to_be(3.141592653589793);
      });
   });
}