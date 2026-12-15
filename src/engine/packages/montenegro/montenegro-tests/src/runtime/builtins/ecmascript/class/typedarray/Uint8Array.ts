import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs: string[] = [];

export function make_test() {
   describe('Uint8Array', () => {
      it('should verify unsigned 8-bit integers', async () => {
         const source = `\
import type { i32, u32, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_ubyte(): u32 {
   const arr = new Uint8Array();

   arr.length = 10;
   arr.z_$data_ptr = __wasm_memory_malloc(10);
   
   arr.fill(255, 0, 10);

   return arr.get(0);
}
`;

         const result = await run_aot_test(source, temp_dirs);
         const exports = result.wasm.exports as any;

         expect(exports.test_ubyte()).to_be(255);
      });
   });
}