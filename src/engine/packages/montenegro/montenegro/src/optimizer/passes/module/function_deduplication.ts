'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/optimizer/passes/module/function_deduplication.ts
 */

import type { IMontenegroEmitter, FunctionBody } from '@eldritch-engine/type-utils/montenegro/emitter';
import type { IModuleOptimizerPass } from '@eldritch-engine/type-utils/montenegro/optimizer';
import { Opcodes, type WasmInstruction } from '@eldritch-engine/type-utils/montenegro/wasm';

export class FunctionDeduplicationPass implements IModuleOptimizerPass {
   run(emitter: IMontenegroEmitter): void {
      const import_count = emitter.imports.length;
      const original_functions = emitter.functions;

      const unique_hashes = new Map<string, number>();
      const old_to_new_index = new Map<number, number>();

      const pruned_functions: FunctionBody[] = [];
      let next_local_index = 0;

      for (let i = 0; i < original_functions.length; i++) {
         const func = original_functions[i]!;
         const old_global_idx = import_count + i;
         const hash = this.z_$compute_hash(func);

         if (unique_hashes.has(hash)) {
            const existing_local_idx = unique_hashes.get(hash)!;
            const existing_global_idx = import_count + existing_local_idx;

            old_to_new_index.set(old_global_idx, existing_global_idx);
         } else {
            unique_hashes.set(hash, next_local_index);
            old_to_new_index.set(old_global_idx, import_count + next_local_index);
            pruned_functions.push(func);

            next_local_index++;
         }
      }

      if (pruned_functions.length === original_functions.length) {
         return;
      }

      emitter.functions.length = 0;
      emitter.functions.push(...pruned_functions);

      for (const func of emitter.functions) {
         for (const inst of func.instructions) {
            this.z_$remap_instruction(inst, old_to_new_index, import_count);
         }
      }

      for (const exp of emitter.exports) {
         if (exp.kind === 'func') {
            const new_idx = old_to_new_index.get(exp.index);

            if (new_idx != null) {
               exp.index = new_idx;
            }
         }
      }

      const new_declared = new Set<number>();

      for (const idx of emitter.declared_functions) {
         const new_idx = old_to_new_index.get(idx);

         if (new_idx != null) {
            new_declared.add(new_idx);
         } else if (idx < import_count) {
            new_declared.add(idx);
         }
      }

      emitter.declared_functions.clear();

      for (const idx of new_declared) {
         emitter.declared_functions.add(idx);
      }

      if (emitter.start_function_index != null) {
         const new_start = old_to_new_index.get(emitter.start_function_index);

         if (new_start != null) {
            emitter.start_function_index = new_start;
         }
      }
   }

   // i hate this
   z_$compute_hash(
      func: FunctionBody
   ): string {
      let hash = `T:${func.type_index}|P:${func.params.length}|R:${func.return_type ?? 'v'}|`;

      hash += 'L:';

      for (const g of func.locals) {
         hash += `${g.count}x${g.type},`;
      }

      hash += '|I:';

      for (const inst of func.instructions) {
         hash += `${inst.opcode}`;

         if (inst.immediates.length > 0) {
            hash += '[';

            for (const imm of inst.immediates) {
               if (Array.isArray(imm)) {
                  hash += `[${imm.join(',')}]`;
               } else if (imm instanceof Uint8Array) {
                  hash += `U8(${imm.length})`;
               } else {
                  switch (typeof imm) {
                     case 'bigint': {
                        hash += `${imm}n`;

                        break;
                     }

                     case 'number':
                     case 'string':
                     case 'boolean': {
                        hash += `${imm}`;

                        break;
                     }

                     default: {
                        hash += '?';
                     }
                  }
               }

               hash += ',';
            }

            hash += ']';
         }

         hash += ';';
      }

      return hash;
   }

   z_$remap_instruction(
      inst: WasmInstruction,
      //
      map: Map<number, number>,
      //
      import_count: number
   ) {
      switch (inst.opcode) {
         case Opcodes.call:
         case Opcodes.return_call:
         case Opcodes.ref_func: {
            const old_idx = inst.immediates[0] as number;

            if (old_idx >= import_count) {
               const new_idx = map.get(old_idx);

               if (new_idx != null) {
                  inst.immediates[0] = new_idx;
               }
            }

            break;
         }

         default: {
            if (inst.metadata?.kind === 'func_idx_ref') {
               const old_idx = inst.immediates[0] as number;

               if (old_idx >= import_count) {
                  const new_idx = map.get(old_idx);

                  if (new_idx != null) {
                     inst.immediates[0] = new_idx;
                  }
               }
            }

            break;
         }
      }

   }
}