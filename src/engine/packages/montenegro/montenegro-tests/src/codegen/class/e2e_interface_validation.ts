'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/codegen/class/e2e_interface_validation.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs_to_clean: string[] = [];

export function make_test() {
   describe('interface validation', () => {
      it('should pass if all required properties are implemented with matching types', async () => {
         const source_code = `\
import type { u32, t } from '@eldritch-engine/type-utils/guerrero/markers';

export interface Identifiable {
   id: t<u32>;
}

export class User implements Identifiable {
   id: t<u32> = 1;
}

@WasmExport()
export function entry(): t<u32> {
   const u = new User();

   return u.id;
}
`;
         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.entry()).to_be(1);
      });

      it('should fail if a required property is missing', async () => {
         const source_code = `\
import type { u32, t } from '@eldritch-engine/type-utils/guerrero/markers';

export interface IMissing {
   required_val: t<u32>;
}

export class FailBot implements IMissing {
}
`;
         await expect(run_aot_test(source_code, temp_dirs_to_clean))
            .rejects.to_throw(/fails to implement interface 'IMissing': missing required property 'required_val'/);
      });

      it('should fail if a property type does not match the interface', async () => {
         const source_code = `\
import type { u32, i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

export interface ITypeContract {
   value: t<u32>;
}

export class BadType implements ITypeContract {
   value: t<i32> = -1;
}
`;

         await expect(run_aot_test(source_code, temp_dirs_to_clean))
            .rejects.to_throw(/fails to implement interface 'ITypeContract': type mismatch for property 'value'/);
      });

      it('should handle interface inheritance correctly', async () => {
         const source_code = `\
import type { u32, t } from '@eldritch-engine/type-utils/guerrero/markers';

export interface A {
   a: t<u32>;
}

export interface B extends A {
   b: t<u32>;
}

export class Implementation implements B {
   a: t<u32> = 1;
}
`;

         await expect(run_aot_test(source_code, temp_dirs_to_clean))
            .rejects.to_throw(/fails to implement interface 'B': missing required property 'b'/);
      });

      it('should allow satisfying an interface via an accessor (getter)', async () => {
         const source_code = `\
import type { u32, t } from '@eldritch-engine/type-utils/guerrero/markers';

export interface IRead {
   val: t<u32>;
}

export class GetterImpl implements IRead {
   @WasmExport()
   get val(): t<u32> {
      return 42; 
   }
}

@WasmExport()
export function entry(): t<u32> {
   const g = new GetterImpl();

   return g.val;
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.entry()).to_be(42);
      });
   });
}