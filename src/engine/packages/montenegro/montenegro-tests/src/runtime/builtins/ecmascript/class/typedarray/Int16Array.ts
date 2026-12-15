import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs: string[] = [];

export function make_test() {
   describe('Int16Array', () => {
      it('should verify signed 16-bit integers', async () => {
         const source = `\
import type { i32, i16, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_short(): i32 {
   const arr = new Int16Array();

   arr.length = 2;
   arr.z_$data_ptr = __wasm_memory_malloc(4);
   
   arr.set(0, 32767);
   arr.set(1, -32768);
   
   return arr.get(1) as t<i32>;
}
`;

         const result = await run_aot_test(source, temp_dirs);
         const exports = result.wasm.exports as any;

         expect(exports.test_short()).to_be(-32768);
      });
   });
}