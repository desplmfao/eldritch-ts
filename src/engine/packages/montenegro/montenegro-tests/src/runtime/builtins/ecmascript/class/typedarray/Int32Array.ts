import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs: string[] = [];

export function make_test() {
   describe('Int32Array', () => {
      it('should verify signed 32-bit integers', async () => {
         const source = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_int(): i32 {
   const arr = new Int32Array();

   arr.length = 10;
   arr.z_$data_ptr = __wasm_memory_malloc(40);
   
   arr.fill(-5, 0, 10);

   return arr.get(9);
}
`;

         const result = await run_aot_test(source, temp_dirs);
         const exports = result.wasm.exports as any;

         expect(exports.test_int()).to_be(-5);
      });
   });
}