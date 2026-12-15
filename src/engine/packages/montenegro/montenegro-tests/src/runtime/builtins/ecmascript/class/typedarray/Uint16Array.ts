import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs: string[] = [];

export function make_test() {
   describe('Uint16Array', () => {
      it('should verify unsigned 16-bit integers', async () => {
         const source = `\
import type { i32, u16, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_ushort(): i32 {
   const arr = new Uint16Array();

   arr.length = 1;
   arr.z_$data_ptr = __wasm_memory_malloc(2);
   
   arr.set(0, 65535);

   return arr.get(0) as t<i32>;
}
`;

         const result = await run_aot_test(source, temp_dirs);
         const exports = result.wasm.exports as any;

         expect(exports.test_ushort()).to_be(65535);
      });
   });
}