import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs: string[] = [];

export function make_test() {
   describe('BigUint64Array', () => {
      it('should manage 64-bit unsigned data', async () => {
         const source = `\
import type { i32, u64, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_ops(): u64 {
   const arr = new BigUint64Array();

   arr.length = 2;
   arr.z_$data_ptr = __wasm_memory_malloc(16);
   
   arr.set(0, 18446744073709551615n);
   arr.set(1, 100n);
   
   return arr.get(0);
}
`;

         const result = await run_aot_test(source, temp_dirs);
         const exports = result.wasm.exports as any;

         const val = BigInt.asUintN(64, exports.test_ops());

         expect(val).to_be(18446744073709551615n);
      });
   });
}