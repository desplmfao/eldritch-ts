'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/codegen/class/e2e_class_instanceof.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs: string[] = [];

export function make_test() {
   describe('instanceof operator', () => {
      it('should correctly resolve instanceof for direct class matches', async () => {
         const source = `\
import type { bool, str, f64, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Animal {
   name: t<str> = 'none';
}

class Rock {
   hardness: t<f64> = 10;
}

@WasmExport()
export function test_direct(): t<bool> {
   const a = new Animal();
   
   return a instanceof Animal;
}

@WasmExport()
export function test_mismatch(): t<bool> {
   const a = new Animal();
   
   return a instanceof Rock;
}
`;

         const instance = await run_aot_test(source, temp_dirs);
         const exports = instance.wasm.exports as any;

         expect(exports.test_direct()).to_be(1);
         expect(exports.test_mismatch()).to_be(0);
      });

      it('should resolve instanceof correctly through inheritance hierarchies', async () => {
         const source = `\
import type { bool, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Base {}
class Child extends Base {}
class GrandChild extends Child {}
class Stranger {}

@WasmExport()
export function test_inheritance(): t<bool> {
   const c = new Child();
   const gc = new GrandChild();

   const c_is_base = c instanceof Base;
   const gc_is_base = gc instanceof Base;
   const c_is_stranger = c instanceof Stranger;

   return (c_is_base && gc_is_base && !c_is_stranger) as t<bool>;
}
`;

         const instance = await run_aot_test(source, temp_dirs);
         const exports = instance.wasm.exports as any;

         expect(exports.test_inheritance()).to_be(1);
      });

      it('should return false when the instance is null even if types match', async () => {
         const source = `\
import type { bool, i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Item {}

@WasmExport()
export function test_null(ptr: t<i32>): t<bool> {
   const item = ptr as Item;

   return item instanceof Item;
}
`;

         const instance = await run_aot_test(source, temp_dirs);
         const exports = instance.wasm.exports as any;

         expect(exports.test_null(1024)).to_be(1);
         expect(exports.test_null(0)).to_be(0);
      });

      it('should statically resolve instanceof inside monomorphized generic functions', async () => {
         const source = `\
import type { bool, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Target {}
class Other {}

function check_is_target<T>(val: T): t<bool> {
   return val instanceof Target;
}

@WasmExport()
export function test_generic_match(): t<bool> {
   const t = new Target();

   return check_is_target(t);
}

@WasmExport()
export function test_generic_mismatch(): t<bool> {
   const o = new Other();

   return check_is_target(o);
}
`;

         const instance = await run_aot_test(source, temp_dirs);
         const exports = instance.wasm.exports as any;

         expect(exports.test_generic_match()).to_be(1);
         expect(exports.test_generic_mismatch()).to_be(0);
      });

      it('should evaluate the left-hand side expression for side effects even if result is statically false', async () => {
         const source = `\
import type { bool, i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Unrelated {}
class SomeOtherClass {}

let counter: t<i32> = 0;

function get_instance(): Unrelated {
   counter = counter + 1;

   return new Unrelated();
}

@WasmExport()
export function test_side_effects(): t<i32> {
   const res = get_instance() instanceof SomeOtherClass; 
   
   return counter;
}
`;

         const instance = await run_aot_test(source, temp_dirs);
         const exports = instance.wasm.exports as any;

         expect(exports.test_side_effects()).to_be(1);
      });
   });
}