import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs: string[] = [];

export function make_test() {
   describe('DataView', () => {
      it('should verify all numeric accessors', async () => {
         const source = `\
import type { u32, f64, t } from '@eldritch-engine/type-utils/guerrero/markers';

@WasmExport()
export function test_dataview(): u32 {
   const buffer = new ArrayBuffer(64);
   const view = new DataView(buffer, 8, 32);
   
   if (view.byteOffset !== 8) {
      return 1;
   }

   if (view.byteLength !== 32) {
      return 2;
   }
   
   view.setUint32(0, 0xDEADBEEF);

   if (view.getUint32(0) != 0xDEADBEEF) {
      return 3;
   }
   
   view.setFloat64(4, 3.14159);

   const fv = view.getFloat64(4);

   if (
      fv < 3.14
      || fv > 3.15
   ) {
      return 4;
   }
   
   return 0;
}
`;

         const result = await run_aot_test(source, temp_dirs);
         const exports = result.wasm.exports as any;

         expect(exports.test_dataview()).to_be(0);
      });
   });
}