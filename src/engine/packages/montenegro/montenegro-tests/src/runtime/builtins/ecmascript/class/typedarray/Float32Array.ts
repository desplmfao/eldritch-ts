import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs: string[] = [];

export function make_test() {
   describe('Float32Array', () => {
      it('should handle single precision floats', async () => {
         const source = `\
import type { i32, f32, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_floats(): f32 {
   const arr = new Float32Array();

   arr.length = 5;
   arr.z_$data_ptr = __wasm_memory_malloc(20);
   
   arr.set(0, 1.23 as t<f32>);
   arr.fill(2.0 as t<f32>, 1, 5);
   
   return arr.get(0) + arr.get(4);
}
`;

         const result = await run_aot_test(source, temp_dirs);
         const exports = result.wasm.exports as any;

         expect(exports.test_floats()).to_be_close_to(3.23, 5);
      });
   });
}