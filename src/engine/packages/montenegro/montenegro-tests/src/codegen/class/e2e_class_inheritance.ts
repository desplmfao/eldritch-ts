'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/codegen/class/e2e_class_inheritance.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs_to_clean: string[] = [];

export function make_test() {
   describe('inheritance and super()', () => {
      it('should initialize inherited fields with default values', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Base {
   health: t<i32> = 100;
}

class Child extends Base {
   @WasmExport()
   get_health(): t<i32> {
      return this.health;
   }
}

@WasmExport()
export function test_init(): t<i32> {
   const c = new Child();

   return c.get_health();
}
`;
         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.test_init()).to_be(100);
      });

      it('should support manual super() calls with arguments', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Base {
   id: t<i32> = 0;
   
   constructor(initial_id: t<i32>) {
      this.id = initial_id;
   }
}

class Child extends Base {
   constructor(val: t<i32>) {
      super(val * 2);
   }

   @WasmExport()
   get_id(): t<i32> {
      return this.id;
   }
}

@WasmExport()
export function entry_test(v: t<i32>): t<i32> {
   const c = new Child(v);

   return c.get_id();
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.entry_test(10)).to_be(20);
      });

      it('should support super() argument passthrough using a funcref', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

function calculate_offset(
   v: t<i32>
): t<i32> {
   return v + 100;
}

class Base {
   data: t<i32> = 0;

   constructor(v: t<i32>) {
      this.data = v;
   }
}

class Child extends Base {
   constructor(
      v: t<i32>,
      op: (x: t<i32>) => t<i32>
   ) {
      super(op(v));
   }

   @WasmExport()
   get_data(): t<i32> {
      return this.data;
   }
}

@WasmExport()
export function test_super_funcref_passthrough(
   v: t<i32>
): t<i32> {
   const c = new Child(v, calculate_offset);

   return c.get_data();
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.test_super_funcref_passthrough(50)).to_be(150);
      });

      it('should ensure constructors are not pruned by tree shaking when used with new', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Important {
   val: t<i32> = 42;
}

@WasmExport()
export function entry(): t<i32> {
   const obj = new Important();

   return obj.val;
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.entry()).to_be(42);
      });

      it('should execute hierarchy initialization in correct order (Base then Child)', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Base {
   state: t<i32> = 1;
}

class Child extends Base {
   override state: t<i32> = 2;
   
   @WasmExport()
   get_state(): t<i32> {
      return this.state;
   }
}

@WasmExport()
export function test_order(): t<i32> {
   const c = new Child();

   return c.get_state();
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;

         expect(exports.test_order()).to_be(2);
      });
   });
}