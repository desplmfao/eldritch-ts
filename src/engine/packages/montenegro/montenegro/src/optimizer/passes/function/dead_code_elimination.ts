'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/optimizer/passes/function/dead_code_elimination.ts
 */

import type { FunctionBody } from '@eldritch-engine/type-utils/montenegro/emitter';
import type { IFunctionOptimizerPass } from '@eldritch-engine/type-utils/montenegro/optimizer';
import { Opcodes, type WasmInstruction } from '@eldritch-engine/type-utils/montenegro/wasm';

export class DeadCodeEliminationPass implements IFunctionOptimizerPass {
   run(body: FunctionBody): void {
      if (body.instructions.length === 0) {
         return;
      }

      const new_instructions: WasmInstruction[] = [];

      let is_dead = false;
      let depth = 0;

      for (const inst of body.instructions) {
         const op = inst.opcode;

         switch (op) {
            case Opcodes.block:
            case Opcodes.loop:
            case Opcodes.if: {
               depth++;

               break;
            }

            case Opcodes.end: {
               depth--;

               break;
            }
         }

         if (!is_dead) {
            new_instructions.push(inst);

            if (depth === 0) {
               switch (op) {
                  case Opcodes.return:
                  case Opcodes.br:
                  case Opcodes.unreachable:
                  case Opcodes.throw:
                  case Opcodes.return_call:
                  case Opcodes.return_call_indirect:
                  case Opcodes.return_call_ref: {
                     is_dead = true;

                     break;
                  }
               }
            }
         }
      }

      body.instructions = new_instructions;
   }
}