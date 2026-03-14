'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/optimizer/passes/module/tree_shaking.ts
 */

import type { IMontenegroEmitter, FunctionBody, ImportDefinition, WasmSignature, GlobalDefinition } from '@eldritch-engine/type-utils/montenegro/emitter';
import type { IModuleOptimizerPass } from '@eldritch-engine/type-utils/montenegro/optimizer';
import { Opcodes, Valtype, unpack_typed_ref, pack_typed_ref } from '@eldritch-engine/type-utils/montenegro/wasm';

export class TreeShakingPass implements IModuleOptimizerPass {
   run(
      emitter: IMontenegroEmitter
   ): void {
      const original_import_count = emitter.imports.length;
      const original_locals = emitter.functions;

      const reachable_functions = new Set<number>();
      const reachable_globals = new Set<number>();
      const func_worklist: number[] = [];

      for (const exp of emitter.exports) {
         switch (exp.kind) {
            case 'func': {
               func_worklist.push(exp.index);

               break;
            }

            case 'global': {
               reachable_globals.add(exp.index);

               break;
            }
         }
      }

      if (emitter.start_function_index != null) {
         func_worklist.push(emitter.start_function_index + original_import_count);
      }

      while (func_worklist.length > 0) {
         const func_idx = func_worklist.pop()!;

         if (reachable_functions.has(func_idx)) {
            continue;
         }

         reachable_functions.add(func_idx);

         const body_idx = func_idx - original_import_count;

         if (
            body_idx >= 0
            && body_idx < original_locals.length
         ) {
            const body = original_locals[body_idx]!;

            for (const inst of body.instructions) {
               switch (inst.opcode) {
                  case Opcodes.call:
                  case Opcodes.return_call:
                  case Opcodes.ref_func: {
                     func_worklist.push(inst.immediates[0] as number);

                     break;
                  }

                  case Opcodes.global_get:
                  case Opcodes.global_set: {
                     reachable_globals.add(inst.immediates[0] as number);

                     break;
                  }

                  default: {
                     if (inst.metadata?.kind === 'func_idx_ref') {
                        func_worklist.push(inst.immediates[0] as number);
                     }

                     break;
                  }
               }
            }
         }
      }

      const new_imports: ImportDefinition[] = [];
      const import_map = new Map<number, number>();

      for (let i = 0; i < emitter.imports.length; i++) {
         if (reachable_functions.has(i)) {
            import_map.set(i, new_imports.length);
            new_imports.push(emitter.imports[i]!);
         }
      }

      const new_import_count = new_imports.length;
      const new_locals: FunctionBody[] = [];
      const local_func_map = new Map<number, number>();

      for (let i = 0; i < original_locals.length; i++) {
         const old_global_idx = i + original_import_count;

         if (reachable_functions.has(old_global_idx)) {
            local_func_map.set(old_global_idx, new_locals.length + new_import_count);
            new_locals.push(original_locals[i]!);
         }
      }

      const new_globals: GlobalDefinition[] = [];
      const global_map = new Map<number, number>();

      for (let i = 0; i < emitter.globals.length; i++) {
         if (reachable_globals.has(i)) {
            global_map.set(i, new_globals.length);
            new_globals.push(emitter.globals[i]!);
         }
      }

      const global_func_map = new Map([...import_map, ...local_func_map]);

      emitter.imports = new_imports;
      emitter.functions = new_locals;
      emitter.globals = new_globals;

      for (const func of emitter.functions) {
         for (const inst of func.instructions) {
            switch (inst.opcode) {
               case Opcodes.call:
               case Opcodes.return_call:
               case Opcodes.ref_func: {
                  const old_idx = inst.immediates[0] as number;
                  const new_idx = global_func_map.get(old_idx);

                  if (new_idx != null) {
                     inst.immediates[0] = new_idx;
                  }

                  break;
               }

               case Opcodes.global_get:
               case Opcodes.global_set: {
                  const old_idx = inst.immediates[0] as number;
                  const new_idx = global_map.get(old_idx);

                  if (new_idx != null) {
                     inst.immediates[0] = new_idx;
                  }

                  break;
               }

               default: {
                  if (inst.metadata?.kind === 'func_idx_ref') {
                     const old_idx = inst.immediates[0] as number;
                     const new_idx = global_func_map.get(old_idx);

                     if (new_idx != null) {
                        inst.immediates[0] = new_idx;
                     }
                  }

                  break;
               }
            }
         }
      }

      emitter.exports = emitter.exports
         .filter((exp) => {
            switch (exp.kind) {
               case 'func': {
                  return global_func_map.has(exp.index);
               }

               case 'global': {
                  return global_map.has(exp.index);
               }

               default: {
                  return true;
               }
            }
         })
         .map((exp) => {
            switch (exp.kind) {
               case 'func': {
                  exp.index = global_func_map.get(exp.index)!;

                  break;
               }

               case 'global': {
                  exp.index = global_map.get(exp.index)!;

                  break;
               }
            }

            return exp;
         });

      if (emitter.start_function_index != null) {
         const old_global = emitter.start_function_index + original_import_count;
         const new_global = global_func_map.get(old_global);

         if (new_global != null) {
            emitter.start_function_index = new_global - new_import_count;
         }
      }

      this.z_$prune_signatures(emitter);
   }

   z_$prune_signatures(
      emitter: IMontenegroEmitter
   ): void {
      const used_signature_indices = new Set<number>();
      const signature_worklist: number[] = [];

      const add_used_type = (t: number | undefined) => {
         if (t == null) {
            return;
         }

         const unpacked = unpack_typed_ref(t);

         if (
            unpacked
            && !used_signature_indices.has(unpacked.index)
         ) {
            used_signature_indices.add(unpacked.index);
            signature_worklist.push(unpacked.index);
         }
      };

      const add_used_sig = (idx: number) => {
         if (!used_signature_indices.has(idx)) {
            used_signature_indices.add(idx);
            signature_worklist.push(idx);
         }
      };

      for (const imp of emitter.imports) {
         add_used_sig(imp.type_index);

         for (const p of imp.params) {
            add_used_type(p);
         }

         add_used_type(imp.return_type);
      }

      for (const func of emitter.functions) {
         add_used_sig(func.type_index);

         for (const p of func.params) {
            add_used_type(p);
         }

         add_used_type(func.return_type);

         for (const group of func.locals) {
            add_used_type(group.type);
         }

         for (const inst of func.instructions) {
            switch (inst.opcode) {
               case Opcodes.call_indirect:
               case Opcodes.return_call_indirect:
               case Opcodes.call_ref:
               case Opcodes.return_call_ref:
               case Opcodes.struct_new:
               case Opcodes.struct_new_default:
               case Opcodes.array_new:
               case Opcodes.array_new_default:
               case Opcodes.ref_test:
               case Opcodes.ref_cast:
               case Opcodes.ref_null: {
                  add_used_sig(inst.immediates[0] as number);

                  break;
               }

               case Opcodes.struct_get:
               case Opcodes.struct_get_s:
               case Opcodes.struct_get_u:
               case Opcodes.struct_set:
               case Opcodes.array_new_fixed:
               case Opcodes.array_new_data:
               case Opcodes.array_new_elem:
               case Opcodes.array_copy:
               case Opcodes.array_init_data:
               case Opcodes.array_init_elem:
               case Opcodes.br_on_cast:
               case Opcodes.br_on_cast_fail: {
                  for (const imm of inst.immediates) {
                     if (
                        typeof imm === 'number'
                        && imm < 10000
                     ) {
                        add_used_sig(imm);
                     }
                  }

                  break;
               }
            }
         }
      }

      for (const g of emitter.globals) {
         add_used_type(g.type);
      }

      const old_signatures = emitter.signatures as WasmSignature[];

      while (signature_worklist.length > 0) {
         const idx = signature_worklist.pop()!;
         const sig = old_signatures[idx];

         if (sig) {
            for (const p of sig.params) {
               add_used_type(p);
            }

            add_used_type(sig.return_type);
         }
      }

      const new_signatures: WasmSignature[] = [];
      const sig_map = new Map<number, number>();

      for (let i = 0; i < old_signatures.length; i++) {
         if (used_signature_indices.has(i)) {
            sig_map.set(i, new_signatures.length);
            new_signatures.push(old_signatures[i]!);
         }
      }

      emitter.signatures = new_signatures;

      const remap_valtype = (t: number): number => {
         const unpacked = unpack_typed_ref(t);

         if (unpacked) {
            const new_idx = sig_map.get(unpacked.index);

            if (new_idx != null) {
               return pack_typed_ref(unpacked.kind as Valtype.ref, new_idx);
            }
         }

         return t;
      };

      for (const sig of new_signatures) {
         sig.params = sig.params.map(remap_valtype);

         if (sig.return_type != null) {
            sig.return_type = remap_valtype(sig.return_type);
         }
      }

      for (const imp of emitter.imports) {
         imp.type_index = sig_map.get(imp.type_index)!;
         imp.params = imp.params.map(remap_valtype);

         if (imp.return_type != null) {
            imp.return_type = remap_valtype(imp.return_type);
         }
      }

      for (const func of emitter.functions) {
         func.type_index = sig_map.get(func.type_index)!;
         func.params = func.params.map(remap_valtype);

         if (func.return_type != null) {
            func.return_type = remap_valtype(func.return_type);
         }

         for (const group of func.locals) {
            group.type = remap_valtype(group.type);
         }

         for (const inst of func.instructions) {
            switch (inst.opcode) {
               case Opcodes.call_indirect:
               case Opcodes.return_call_indirect:
               case Opcodes.call_ref:
               case Opcodes.return_call_ref:
               case Opcodes.struct_new:
               case Opcodes.struct_new_default:
               case Opcodes.array_new:
               case Opcodes.array_new_default:
               case Opcodes.ref_test:
               case Opcodes.ref_cast:
               case Opcodes.ref_null: {
                  inst.immediates[0] = sig_map.get(inst.immediates[0] as number)!;

                  break;
               }

               case Opcodes.struct_get:
               case Opcodes.struct_get_s:
               case Opcodes.struct_get_u:
               case Opcodes.struct_set:
               case Opcodes.array_new_fixed:
               case Opcodes.array_new_data:
               case Opcodes.array_new_elem:
               case Opcodes.array_copy:
               case Opcodes.array_init_data:
               case Opcodes.array_init_elem:
               case Opcodes.br_on_cast:
               case Opcodes.br_on_cast_fail: {
                  for (let m = 0; m < inst.immediates.length; m++) {
                     const imm = inst.immediates[m];

                     if (
                        typeof imm === 'number'
                        && sig_map.has(imm)
                     ) {
                        inst.immediates[m] = sig_map.get(imm)!;
                     }
                  }

                  break;
               }
            }
         }
      }

      for (const g of emitter.globals) {
         g.type = remap_valtype(g.type);
      }
   }
}