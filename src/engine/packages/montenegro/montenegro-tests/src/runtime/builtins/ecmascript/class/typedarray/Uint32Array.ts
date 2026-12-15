import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs: string[] = [];

export function make_test() {
   describe('Uint32Array', () => {
      it('should verify unsigned 32-bit integers', async () => {
         const source = `\
import type { i32, u32, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_uint(): u32 {
   const arr = new Uint32Array();

   arr.length = 2;
   arr.z_$data_ptr = __wasm_memory_malloc(8);
   
   arr.set(0, 4294967295);

   return arr.get(0);
}
`;

         const result = await run_aot_test(source, temp_dirs);
         const exports = result.wasm.exports as any;

         expect(exports.test_uint() >>> 0).to_be(4294967295);
      });
   });
}