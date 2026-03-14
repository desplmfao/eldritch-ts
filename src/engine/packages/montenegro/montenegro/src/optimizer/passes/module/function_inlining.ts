'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/optimizer/passes/module/function_inlining.ts
 */

import type { IMontenegroEmitter, FunctionBody } from '@eldritch-engine/type-utils/montenegro/emitter';
import type { IModuleOptimizerPass } from '@eldritch-engine/type-utils/montenegro/optimizer';
import { Opcodes, type WasmInstruction } from '@eldritch-engine/type-utils/montenegro/wasm';

export class FunctionInliningPass implements IModuleOptimizerPass {
   run(emitter: IMontenegroEmitter): void {
      const import_count = emitter.imports.length;

      let progress = true;
      let limit = 5;

      while (
         progress
         && limit-- > 0
      ) {
         progress = false;

         for (const caller of emitter.functions) {
            const new_stream: WasmInstruction[] = [];

            for (let i = 0; i < caller.instructions.length; i++) {
               const inst = caller.instructions[i]!;

               switch (inst.opcode) {
                  case Opcodes.call: {
                     const target_idx = inst.immediates[0] as number;
                     const body_idx = target_idx - import_count;

                     if (
                        body_idx >= 0
                        && body_idx < emitter.functions.length
                     ) {
                        const target = emitter.functions[body_idx]!;

                        if (this.z_$should_inline(caller, target)) {
                           new_stream.push(...this.z_$inline(caller, target));

                           progress = true;

                           continue;
                        }
                     }

                     break;
                  }
               }

               new_stream.push(inst);
            }

            caller.instructions = new_stream;
         }
      }
   }

   z_$should_inline(
      caller: FunctionBody,
      target: FunctionBody
   ): boolean {
      if (caller.name === target.name) {
         return false;
      }

      if (target.force_inline) {
         return true;
      }

      return false;
   }

   z_$inline(
      caller: FunctionBody,
      target: FunctionBody
   ): WasmInstruction[] {
      const param_count = target.params.length;
      const local_offset = caller.params.length + this.z_$count_locals(caller);
      const target_local_count = target.locals.reduce((a, b) => a + b.count, 0);

      for (const group of target.locals) {
         for (let i = 0; i < group.count; i++) {
            this.z_$inject_local(caller, group.type);
         }
      }

      for (const type of target.params) {
         this.z_$inject_local(caller, type);
      }

      const patch: WasmInstruction[] = [];

      for (let i = param_count - 1; i >= 0; i--) {
         patch.push({
            opcode: Opcodes.local_set,
            immediates: [local_offset + target_local_count + i]
         });
      }

      const return_block_type = target.return_type ?? 0x40; // void

      patch.push({
         opcode: Opcodes.block,
         immediates: [return_block_type]
      });

      let depth = 0;

      for (const t_inst of target.instructions) {
         const cloned = structuredClone(t_inst);

         switch (cloned.opcode) {
            case Opcodes.local_get:
            case Opcodes.local_set:
            case Opcodes.local_tee: {
               const old_idx = cloned.immediates[0] as number;

               if (old_idx < param_count) {
                  cloned.immediates[0] = local_offset + target_local_count + old_idx;
               } else {
                  cloned.immediates[0] = local_offset + (old_idx - param_count);
               }

               break;
            }

            case Opcodes.block:
            case Opcodes.loop:
            case Opcodes.if:
            case Opcodes.try_table: {
               depth++;

               break;
            }

            case Opcodes.return: {
               cloned.opcode = Opcodes.br;
               cloned.immediates = [depth];

               break;
            }

            case Opcodes.return_call: {
               cloned.opcode = Opcodes.call;

               patch.push(cloned);
               patch.push({
                  opcode: Opcodes.br,
                  immediates: [depth]
               });

               continue;
            }

            case Opcodes.return_call_indirect: {
               cloned.opcode = Opcodes.call_indirect;

               patch.push(cloned);
               patch.push({
                  opcode: Opcodes.br,
                  immediates: [depth]
               });

               continue;
            }

            case Opcodes.return_call_ref: {
               cloned.opcode = Opcodes.call_ref;

               patch.push(cloned);
               patch.push({
                  opcode: Opcodes.br,
                  immediates: [depth]
               });

               continue;
            }

            case Opcodes.end: {
               depth--;

               break;
            }
         }

         patch.push(cloned);
      }

      patch.push({
         opcode: Opcodes.end,
         immediates: []
      });

      return patch;
   }

   z_$count_locals(
      body: FunctionBody
   ): number {
      return body.locals
         .reduce((sum, g) => sum + g.count, 0);
   }

   z_$inject_local(
      body: FunctionBody,
      //
      type: number
   ): void {
      const last = body.locals[body.locals.length - 1];

      if (
         last
         && last.type === type
      ) {
         last.count++;
      } else {
         body.locals.push({
            count: 1,
            type
         });
      }
   }
}