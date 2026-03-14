'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-tests/src/codegen/class/e2e_class_params.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { run_aot_test } from '@eldritch-engine/montenegro/index';

const temp_dirs_to_clean: string[] = [];

export function make_test() {
   describe('parameters', () => {
      it('should support passing a class instance directly to a global function', async () => {
         const source_code = `\
import type { i32, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Player {
   id: t<i32> = 0;
   score: t<i32> = 0;
}

@WasmExport()
export function get_player_score(
   player: Player
): t<i32> {
   return player.score;
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;
         const memory = exports.memory as WebAssembly.Memory;

         const pointer = 500;
         const view = new Int32Array(memory.buffer);
         view[pointer / 4] = 1;
         view[pointer / 4 + 1] = 99;

         const result = exports.get_player_score(pointer);

         expect(result).to_be(99);
      });

      it('should support passing a class instance to a method of another class', async () => {
         const source_code = `\
import type { i32, bool, t } from '@eldritch-engine/type-utils/guerrero/markers';

class Entity {
   guid: t<i32> = 0;
}

class Matcher {
   target_guid: t<i32> = 0;

   @WasmExport()
   is_match(
      other: Entity
   ): t<bool> {
      return this.target_guid == other.guid;
   }
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;
         const memory = exports.memory as WebAssembly.Memory;

         const matcher_ptr = 1000;
         const entity_ptr = 2000;
         const view = new Int32Array(memory.buffer);

         view[matcher_ptr / 4] = 777;
         view[entity_ptr / 4] = 777;

         const result = exports.Matcher_is_match(matcher_ptr, entity_ptr);
         expect(result).to_be(1);

         view[entity_ptr / 4] = 888;
         const result2 = exports.Matcher_is_match(matcher_ptr, entity_ptr);
         expect(result2).to_be(0);
      });

      it('should support interfaces as function parameters', async () => {
         const source_code = `\
import type { f32, t } from '@eldritch-engine/type-utils/guerrero/markers';

export interface ITransform {
   x: t<f32>;
   y: t<f32>;
}

@WasmExport()
export function get_sum(
   data: ITransform
): t<f32> {
   return data.x + data.y;
}
`;

         const instance = await run_aot_test(source_code, temp_dirs_to_clean);
         const exports = instance.wasm.exports as any;
         const memory = exports.memory as WebAssembly.Memory;

         const pointer = 3000;
         const view = new Float32Array(memory.buffer);
         view[pointer / 4] = 10.5;
         view[pointer / 4 + 1] = 20.5;

         const result = exports.get_sum(pointer);

         expect(result).to_be(31.0);
      });
   });
}