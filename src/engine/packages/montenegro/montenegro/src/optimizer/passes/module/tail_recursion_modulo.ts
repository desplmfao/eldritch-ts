'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/optimizer/passes/module/tail_recursion_modulo.ts
 */

import type { IMontenegroEmitter, FunctionBody } from '@eldritch-engine/type-utils/montenegro/emitter';
import type { IModuleOptimizerPass } from '@eldritch-engine/type-utils/montenegro/optimizer';
import { Opcodes, Valtype, type WasmInstruction } from '@eldritch-engine/type-utils/montenegro/wasm';

export class TailRecursionModuloPass implements IModuleOptimizerPass {
   run(emitter: IMontenegroEmitter): void {
      const import_count = emitter.imports.length;
      const functions_to_transform: number[] = [];

      for (let i = 0; i < emitter.functions.length; i++) {
         const func = emitter.functions[i]!;

         if (func.name === 'main') {
            continue;
         }

         if (this.z_$is_trm_candidate(func, i + import_count)) {
            functions_to_transform.push(i);
         }
      }

      for (const func_idx of functions_to_transform) {
         this.z_$transform_function(emitter, func_idx);
      }
   }

   z_$is_trm_candidate(
      func: FunctionBody,
      //
      self_idx: number
   ): boolean {
      if (!func.return_type) {
         return false;
      }

      let has_recursive_call = false;

      for (let i = 0; i < func.instructions.length; i++) {
         const inst = func.instructions[i]!;

         if (
            inst.opcode === Opcodes.call
            && inst.immediates[0] === self_idx
         ) {
            const next = func.instructions[i + 1];
            const next_next = func.instructions[i + 2];

            if (
               next
               && this.z_$is_associative_op(next.opcode)
               && next_next
               && next_next.opcode === Opcodes.return
            ) {
               has_recursive_call = true;

               break;
            }
         }
      }
      return has_recursive_call;
   }

   z_$is_associative_op(op: Opcodes): boolean {
      switch (op) {
         case Opcodes.i32_add:
         case Opcodes.i64_add:
         case Opcodes.i32_mul:
         case Opcodes.i64_mul:
         case Opcodes.i32_and:
         case Opcodes.i64_and:
         case Opcodes.i32_or:
         case Opcodes.i64_or:
         case Opcodes.i32_xor:
         case Opcodes.i64_xor: {
            return true;
         }

         default: {
            return false;
         }
      }
   }

   z_$get_identity_const(op: Opcodes): number | bigint {
      switch (op) {
         case Opcodes.i32_add:
         case Opcodes.i32_or:
         case Opcodes.i32_xor: {
            return 0;
         }

         case Opcodes.i64_add:
         case Opcodes.i64_or:
         case Opcodes.i64_xor: {
            return 0n;
         }

         case Opcodes.i32_mul: {
            return 1;
         }

         case Opcodes.i64_mul: {
            return 1n;
         }

         case Opcodes.i32_and: {
            return 0xFFFFFFFF;
         }

         case Opcodes.i64_and: {
            return 0xFFFFFFFFFFFFFFFFn;
         }

         default: {
            return 0;
         }
      }

   }

   z_$transform_function(
      emitter: IMontenegroEmitter,
      //
      local_idx: number
   ): void {
      const func = emitter.functions[local_idx]!;
      const import_count = emitter.imports.length;
      const self_global_idx = local_idx + import_count;

      let target_op: Opcodes = Opcodes.nop;

      for (const inst of func.instructions) {
         if (this.z_$is_associative_op(inst.opcode)) {
            target_op = inst.opcode;

            break;
         }
      }

      const original_params = [...func.params];
      const acc_type = func.return_type!;

      const new_params = [...original_params, acc_type];
      const new_type_idx = emitter.register_signature(new_params, acc_type);

      const internal_name = `${func.name}_trm_internal`;
      const acc_local_idx = new_params.length - 1;

      const new_instructions: WasmInstruction[] = [];

      for (let i = 0; i < func.instructions.length; i++) {
         const inst = func.instructions[i]!;

         switch (inst.opcode) {
            case Opcodes.return: {
               new_instructions.push({
                  opcode: Opcodes.local_get,
                  immediates: [acc_local_idx]
               });

               new_instructions.push({
                  opcode: target_op,
                  immediates: []
               });

               new_instructions.push(inst);

               continue;
            }

            // @ts-expect-error - intentional fallthrough
            case Opcodes.call: {
               if (inst.immediates[0] === self_global_idx) {
                  const next = func.instructions[i + 1];

                  if (
                     next
                     && next.opcode === target_op
                  ) {
                     new_instructions.push({
                        opcode: Opcodes.local_get,
                        immediates: [acc_local_idx]
                     });

                     new_instructions.push({
                        opcode: target_op,
                        immediates: []
                     });

                     new_instructions.push({
                        opcode: Opcodes.return_call,
                        immediates: [emitter.functions.length + import_count]
                     });

                     i++;

                     continue;
                  }
               }
            }

            default: {
               if (
                  i === func.instructions.length - 1
                  && !this.z_$is_associative_op(inst.opcode)
               ) {
                  new_instructions.push({
                     opcode: Opcodes.local_get,
                     immediates: [acc_local_idx]
                  });

                  new_instructions.push({
                     opcode: target_op,
                     immediates: []
                  });

                  new_instructions.push(inst);

                  continue;
               }

               break;
            }
         }

         new_instructions.push(inst);
      }

      emitter.functions.push({
         name: internal_name,
         params: new_params,
         return_type: acc_type,
         type_index: new_type_idx,
         locals: structuredClone(func.locals),
         instructions: new_instructions,
         force_inline: false,
         is_cold: false
      });

      const internal_global_idx = emitter.functions.length - 1 + import_count;

      func.instructions = [
         ...(
            original_params
               .map((_, idx) => ({
                  opcode: Opcodes.local_get,
                  immediates: [idx]
               })) as WasmInstruction[]
         ),
         {
            opcode: (acc_type === Valtype.i64 ? Opcodes.i64_const : Opcodes.i32_const),
            immediates: [this.z_$get_identity_const(target_op)]
         } as WasmInstruction,
         {
            opcode: Opcodes.call,
            immediates: [internal_global_idx]
         } as WasmInstruction,
         {
            opcode: Opcodes.return,
            immediates: []
         } as WasmInstruction
      ];
   }
}