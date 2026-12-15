import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs: string[] = [];

export function make_test() {
   describe('ArrayBuffer', () => {
      it('should verify allocation, resizing, and transfer', async () => {
         const source = `\
import type { u32, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_buffer(): u32 {
   const buf = new ArrayBuffer(100);

   if (buf.byteLength !== 100) {
      return 1;
   }
   
   buf.resize(200);

   if (buf.byteLength !== 200) {
      return 2;
   }
   
   const buf2 = buf.transfer(300);

   if (buf2.byteLength !== 300) {
      return 3;
   }

   if (buf.byteLength !== 0) {   
      return 4;
   }
   
   return 0;
}
`;

         const result = await run_aot_test(source, temp_dirs);
         const exports = result.wasm.exports as any;

         expect(exports.test_buffer()).to_be(0);
      });
   });
}