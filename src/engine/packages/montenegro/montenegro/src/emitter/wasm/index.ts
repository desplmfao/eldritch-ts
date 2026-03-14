'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/emitter/wasm/index.ts
 */

import type {
   DataSegment,
   ExportDefinition,
   FunctionBody,
   GlobalDefinition,
   IMontenegroEmitter,
   ImportDefinition,
   MemoryConfig,
   TableDefinition,
   WasmSignature
} from '@eldritch-engine/type-utils/montenegro/emitter';

import {
   Opcodes,
   Valtype,
   type InstructionImmediates,
   type WasmInstructionMetadata,
   type WasmInstruction
} from '@eldritch-engine/type-utils/montenegro/wasm';

import { WasmEncoder } from '@self/emitter/wasm/encoder';

export class WasmEmitter implements IMontenegroEmitter {
   functions: FunctionBody[] = [];
   imports: ImportDefinition[] = [];
   exports: ExportDefinition[] = [];
   globals: GlobalDefinition[] = [];
   tables: TableDefinition[] = [];
   data_segments: DataSegment[] = [];
   signatures: WasmSignature[] = [];
   signature_map = new Map<string, number>();

   declared_functions = new Set<number>();
   start_function_index?: number;

   current_function?: FunctionBody;

   memory_config?: MemoryConfig;
   is_memory64: boolean = false;

   register_signature(
      params: Valtype[],
      return_type?: Valtype
   ): number {
      const key = `${params.join(',')}->${return_type ?? 'void'}`;
      const existing = this.signature_map.get(key);

      if (existing != null) {
         return existing;
      }

      const idx = this.signatures.length;

      this.signatures.push({ params, return_type });
      this.signature_map.set(key, idx);

      return idx;
   }

   start_function(
      name: string,
      type_index: number,
      params: Valtype[],
      return_type?: Valtype,
      force_inline: boolean = false,
      is_cold: boolean = false
   ): void {
      this.current_function = {
         name,
         params,
         return_type,
         type_index,
         locals: [],
         instructions: [],
         force_inline,
         is_cold
      };

      this.functions.push(this.current_function);
   }

   add_import(
      module: string,
      field: string,
      type_index: number,
      params: Valtype[],
      return_type?: Valtype
   ): void {
      this.imports.push({
         module,
         field,
         type_index,
         params,
         return_type
      });
   }

   add_export(
      name: string,
      kind: 'func' | 'memory' | 'table' | 'global',
      index: number
   ): void {
      this.exports.push({
         name,
         kind,
         index
      });
   }

   add_local(
      type: Valtype
   ): void {
      if (!this.current_function) {
         throw new Error('no active function for local declaration');
      }

      const groups = this.current_function.locals;
      const last_group = groups[groups.length - 1];

      if (
         last_group
         && last_group.type === type
      ) {
         last_group.count++;
      } else {
         groups.push({
            count: 1,
            type
         });
      }
   }

   add_global(
      type: Valtype,
      mutable: boolean,
      init_value: number | bigint | boolean
   ): void {
      const init_instructions: any[] = [];

      switch (type) {
         case Valtype.i32: {
            init_instructions.push({
               opcode: Opcodes.i32_const,
               immediates: [Number(init_value)]
            });

            break;
         }

         case Valtype.i64: {
            init_instructions.push({
               opcode: Opcodes.i64_const,
               immediates: [BigInt(init_value as any)]
            });

            break;
         }

         case Valtype.f32: {
            init_instructions.push({
               opcode: Opcodes.f32_const,
               immediates: [Number(init_value)]
            });

            break;
         }

         case Valtype.f64: {
            init_instructions.push({
               opcode: Opcodes.f64_const,
               immediates: [Number(init_value)]
            });

            break;
         }
         default: {
            throw new Error(`unsupported global type: '${Valtype[type]}'`);
         }
      }

      init_instructions.push({
         opcode: Opcodes.end,
         immediates: []
      });

      this.globals.push({
         type,
         mutable,
         init_instructions
      });
   }

   set_start_function(index: number): void {
      this.start_function_index = index;
   }

   add_data_segment(
      offset: number,
      data: Uint8Array,
      passive: boolean = false
   ): void {
      this.data_segments.push({
         offset,
         data,
         passive
      });
   }

   define_memory(
      min_pages: number,
      max_pages?: number,
      shared: boolean = false
   ): void {
      if (
         shared
         && max_pages == null
      ) {
         throw new Error('shared memory requires a maximum page limit');
      }

      this.memory_config = {
         min_pages,
         max_pages,
         shared
      };
   }

   define_table(
      min: number,
      max?: number,
      type: Valtype = Valtype.funcref
   ): void {
      this.tables.push({
         type,
         min,
         max
      });
   }

   export_memory(
      export_name: string
   ): void {
      this.add_export(export_name, 'memory', 0);
   }

   emit_op<T extends Opcodes>(
      opcode: T,
      ...immediates: InstructionImmediates[T]
   ): void {
      if (!this.current_function) {
         throw new Error('emission attempted outside of function body');
      }

      this.current_function.instructions.push({
         opcode,
         immediates
      });
   }

   emit_op_ext<T extends Opcodes>(
      opcode: T,
      immediates: InstructionImmediates[T],
      metadata: WasmInstructionMetadata
   ): void {
      if (!this.current_function) {
         throw new Error('emission attempted outside of function body');
      }

      this.current_function.instructions.push({
         opcode,
         immediates,
         metadata
      });
   }

   emit_const(
      value: number | bigint | boolean,
      //
      type: Valtype
   ): void {
      switch (type) {
         case Valtype.i32: {
            if (typeof value === 'boolean') {
               return this.emit_op(Opcodes.i32_const, value ? 1 : 0);
            }

            return this.emit_op(Opcodes.i32_const, value as number);
         }

         case Valtype.i64: {
            return this.emit_op(Opcodes.i64_const, BigInt(value as any));
         }

         case Valtype.f32: {
            return this.emit_op(Opcodes.f32_const, value as number);
         }

         case Valtype.f64: {
            return this.emit_op(Opcodes.f64_const, value as number);
         }

         default: {
            throw new Error(`lowering failure: constant emission not supported for type '${Valtype[type]}'`);
         }
      }
   }

   emit_add(type: Valtype): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(Opcodes.i32_add);
         }

         case Valtype.i64: {
            return this.emit_op(Opcodes.i64_add);
         }

         case Valtype.f32: {
            return this.emit_op(Opcodes.f32_add);
         }

         case Valtype.f64: {
            return this.emit_op(Opcodes.f64_add);
         }

         default: {
            throw new Error(`lowering failure: add not supported for type '${Valtype[type]}'`);
         }
      }
   }

   emit_sub(type: Valtype): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(Opcodes.i32_sub);
         }

         case Valtype.i64: {
            return this.emit_op(Opcodes.i64_sub);
         }

         case Valtype.f32: {
            return this.emit_op(Opcodes.f32_sub);
         }

         case Valtype.f64: {
            return this.emit_op(Opcodes.f64_sub);
         }

         default: {
            throw new Error(`lowering failure: sub not supported for type '${Valtype[type]}'`);
         }
      }
   }

   emit_mul(type: Valtype): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(Opcodes.i32_mul);
         }

         case Valtype.i64: {
            return this.emit_op(Opcodes.i64_mul);
         }

         case Valtype.f32: {
            return this.emit_op(Opcodes.f32_mul);
         }

         case Valtype.f64: {
            return this.emit_op(Opcodes.f64_mul);
         }

         default: {
            throw new Error(`lowering failure: mul not supported for type '${Valtype[type]}'`);
         }
      }
   }

   emit_div(type: Valtype, signed: boolean = true): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(signed ? Opcodes.i32_div_s : Opcodes.i32_div_u);
         }

         case Valtype.i64: {
            return this.emit_op(signed ? Opcodes.i64_div_s : Opcodes.i64_div_u);
         }

         case Valtype.f32: {
            return this.emit_op(Opcodes.f32_div);
         }

         case Valtype.f64: {
            return this.emit_op(Opcodes.f64_div);
         }

         default: {
            throw new Error(`lowering failure: div not supported for type '${Valtype[type]}'`);
         }
      }
   }

   emit_rem(type: Valtype, signed: boolean = true): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(signed ? Opcodes.i32_rem_s : Opcodes.i32_rem_u);
         }

         case Valtype.i64: {
            return this.emit_op(signed ? Opcodes.i64_rem_s : Opcodes.i64_rem_u);
         }

         default: {
            throw new Error(`lowering failure: rem only supported for integer types, got '${Valtype[type]}'`);
         }
      }
   }

   emit_and(type: Valtype): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(Opcodes.i32_and);
         }

         case Valtype.i64: {
            return this.emit_op(Opcodes.i64_and);
         }

         case Valtype.v128: {
            return this.emit_op(Opcodes.v128_and);
         }

         default: {
            throw new Error(`lowering failure: bitwise and only supported for integer/simd types, got '${Valtype[type]}'`);
         }
      }
   }

   emit_or(type: Valtype): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(Opcodes.i32_or);
         }

         case Valtype.i64: {
            return this.emit_op(Opcodes.i64_or);
         }

         case Valtype.v128: {
            return this.emit_op(Opcodes.v128_or);
         }

         default: {
            throw new Error(`lowering failure: bitwise or only supported for integer/simd types, got '${Valtype[type]}'`);
         }
      }
   }

   emit_xor(type: Valtype): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(Opcodes.i32_xor);
         }

         case Valtype.i64: {
            return this.emit_op(Opcodes.i64_xor);
         }

         case Valtype.v128: {
            return this.emit_op(Opcodes.v128_xor);
         }

         default: {
            throw new Error(`lowering failure: bitwise xor only supported for integer/simd types, got '${Valtype[type]}'`);
         }
      }
   }

   emit_shl(type: Valtype): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(Opcodes.i32_shl);
         }

         case Valtype.i64: {
            return this.emit_op(Opcodes.i64_shl);
         }

         default: {
            throw new Error(`lowering failure: bitwise shl only supported for integer types, got '${Valtype[type]}'`);
         }
      }
   }

   emit_shr_s(type: Valtype): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(Opcodes.i32_shr_s);
         }

         case Valtype.i64: {
            return this.emit_op(Opcodes.i64_shr_s);
         }

         default: {
            throw new Error(`lowering failure: bitwise shr_s only supported for integer types, got '${Valtype[type]}'`);
         }
      }
   }

   emit_shr_u(type: Valtype): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(Opcodes.i32_shr_u);
         }

         case Valtype.i64: {
            return this.emit_op(Opcodes.i64_shr_u);
         }

         default: {
            throw new Error(`lowering failure: bitwise shr_u only supported for integer types, got '${Valtype[type]}'`);
         }
      }
   }

   emit_vec_add(lane_type: Valtype): void {
      switch (lane_type) {
         case Valtype.i32: {
            return this.emit_op(Opcodes.i32x4_add);
         }

         case Valtype.f32: {
            return this.emit_op(Opcodes.f32x4_add);
         }

         case Valtype.f64: {
            return this.emit_op(Opcodes.f64x2_add);
         }

         default: {
            throw new Error(`lowering failure: simd add not supported for lane type '${Valtype[lane_type]}'`);
         }
      }
   }

   emit_vec_sub(lane_type: Valtype): void {
      switch (lane_type) {
         case Valtype.i32: {
            return this.emit_op(Opcodes.i32x4_sub);
         }

         case Valtype.f32: {
            return this.emit_op(Opcodes.f32x4_sub);
         }

         case Valtype.f64: {
            return this.emit_op(Opcodes.f64x2_sub);
         }

         default: {
            throw new Error(`lowering failure: simd sub not supported for lane type '${Valtype[lane_type]}'`);
         }
      }
   }

   emit_vec_mul(lane_type: Valtype): void {
      switch (lane_type) {
         case Valtype.i32: {
            return this.emit_op(Opcodes.i32x4_mul);
         }

         case Valtype.f32: {
            return this.emit_op(Opcodes.f32x4_mul);
         }

         case Valtype.f64: {
            return this.emit_op(Opcodes.f64x2_mul);
         }

         default: {
            throw new Error(`lowering failure: simd mul not supported for lane type '${Valtype[lane_type]}'`);
         }
      }
   }

   emit_vec_div(lane_type: Valtype): void {
      switch (lane_type) {
         case Valtype.f32: {
            return this.emit_op(Opcodes.f32x4_div);
         }

         case Valtype.f64: {
            return this.emit_op(Opcodes.f64x2_div);
         }

         default: {
            throw new Error(`lowering failure: simd div not supported for lane type '${Valtype[lane_type]}'`);
         }
      }
   }

   emit_atomic_load(type: Valtype, align: number, offset: number): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(Opcodes.i32_atomic_load, align, offset);
         }

         case Valtype.i64: {
            return this.emit_op(Opcodes.i64_atomic_load, align, offset);
         }

         default: {
            throw new Error(`lowering failure: atomic load only supported for integer types`);
         }
      }
   }

   emit_atomic_store(type: Valtype, align: number, offset: number): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(Opcodes.i32_atomic_store, align, offset);
         }

         case Valtype.i64: {
            return this.emit_op(Opcodes.i64_atomic_store, align, offset);
         }

         default: {
            throw new Error(`lowering failure: atomic store only supported for integer types`);
         }
      }
   }

   emit_atomic_rmw_add(type: Valtype, align: number, offset: number): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(Opcodes.i32_atomic_rmw_add, align, offset);
         }

         case Valtype.i64: {
            return this.emit_op(Opcodes.i64_atomic_rmw_add, align, offset);
         }

         default: {
            throw new Error(`lowering failure: atomic rmw add only supported for integer types`);
         }
      }
   }

   emit_atomic_rmw_sub(type: Valtype, align: number, offset: number): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(Opcodes.i32_atomic_rmw_sub, align, offset);
         }

         case Valtype.i64: {
            return this.emit_op(Opcodes.i64_atomic_rmw_sub, align, offset);
         }

         default: {
            throw new Error(`lowering failure: atomic rmw sub only supported for integer types`);
         }
      }
   }

   emit_atomic_rmw_xchg(type: Valtype, align: number, offset: number): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(Opcodes.i32_atomic_rmw_xchg, align, offset);
         }

         case Valtype.i64: {
            return this.emit_op(Opcodes.i64_atomic_rmw_xchg, align, offset);
         }

         default: {
            throw new Error(`lowering failure: atomic xchg only supported for integer types`);
         }
      }
   }

   emit_atomic_rmw_cmpxchg(type: Valtype, align: number, offset: number): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(Opcodes.i32_atomic_rmw_cmpxchg, align, offset);
         }

         case Valtype.i64: {
            return this.emit_op(Opcodes.i64_atomic_rmw_cmpxchg, align, offset);
         }

         default: {
            throw new Error(`lowering failure: atomic cas only supported for integer types`);
         }
      }
   }

   emit_eq(type: Valtype): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(Opcodes.i32_eq);
         }

         case Valtype.i64: {
            return this.emit_op(Opcodes.i64_eq);
         }

         case Valtype.f32: {
            return this.emit_op(Opcodes.f32_eq);
         }

         case Valtype.f64: {
            return this.emit_op(Opcodes.f64_eq);
         }

         default: {
            throw new Error(`lowering failure: eq not supported for type '${Valtype[type]}'`);
         }
      }
   }

   emit_ne(type: Valtype): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(Opcodes.i32_ne);
         }

         case Valtype.i64: {
            return this.emit_op(Opcodes.i64_ne);
         }

         case Valtype.f32: {
            return this.emit_op(Opcodes.f32_ne);
         }

         case Valtype.f64: {
            return this.emit_op(Opcodes.f64_ne);
         }

         default: {
            throw new Error(`lowering failure: ne not supported for type '${Valtype[type]}'`);
         }
      }
   }

   emit_lt(type: Valtype, signed: boolean = true): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(signed ? Opcodes.i32_lt_s : Opcodes.i32_lt_u);
         }

         case Valtype.i64: {
            return this.emit_op(signed ? Opcodes.i64_lt_s : Opcodes.i64_lt_u);
         }

         case Valtype.f32: {
            return this.emit_op(Opcodes.f32_lt);
         }

         case Valtype.f64: {
            return this.emit_op(Opcodes.f64_lt);
         }

         default: {
            throw new Error(`lowering failure: lt not supported for type '${Valtype[type]}'`);
         }
      }
   }

   emit_gt(type: Valtype, signed: boolean = true): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(signed ? Opcodes.i32_gt_s : Opcodes.i32_gt_u);
         }

         case Valtype.i64: {
            return this.emit_op(signed ? Opcodes.i64_gt_s : Opcodes.i64_gt_u);
         }

         case Valtype.f32: {
            return this.emit_op(Opcodes.f32_gt);
         }

         case Valtype.f64: {
            return this.emit_op(Opcodes.f64_gt);
         }

         default: {
            throw new Error(`lowering failure: gt not supported for type '${Valtype[type]}'`);
         }
      }
   }

   emit_le(type: Valtype, signed: boolean = true): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(signed ? Opcodes.i32_le_s : Opcodes.i32_le_u);
         }

         case Valtype.i64: {
            return this.emit_op(signed ? Opcodes.i64_le_s : Opcodes.i64_le_u);
         }

         case Valtype.f32: {
            return this.emit_op(Opcodes.f32_le);
         }

         case Valtype.f64: {
            return this.emit_op(Opcodes.f64_le);
         }

         default: {
            throw new Error(`lowering failure: le not supported for type '${Valtype[type]}'`);
         }
      }
   }

   emit_ge(type: Valtype, signed: boolean = true): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(signed ? Opcodes.i32_ge_s : Opcodes.i32_ge_u);
         }

         case Valtype.i64: {
            return this.emit_op(signed ? Opcodes.i64_ge_s : Opcodes.i64_ge_u);
         }

         case Valtype.f32: {
            return this.emit_op(Opcodes.f32_ge);
         }

         case Valtype.f64: {
            return this.emit_op(Opcodes.f64_ge);
         }

         default: {
            throw new Error(`lowering failure: ge not supported for type '${Valtype[type]}'`);
         }
      }
   }

   emit_load(type: Valtype, align: number, offset: number): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(Opcodes.i32_load, align, offset);
         }

         case Valtype.i64: {
            return this.emit_op(Opcodes.i64_load, align, offset);
         }

         case Valtype.f32: {
            return this.emit_op(Opcodes.f32_load, align, offset);
         }

         case Valtype.f64: {
            return this.emit_op(Opcodes.f64_load, align, offset);
         }

         default: {
            throw new Error(`lowering failure: load not supported for type '${Valtype[type]}'`);
         }
      }
   }

   emit_load_n(
      type: Valtype,
      size_bytes: number,
      align: number,
      offset: number,
      signed: boolean = false
   ): void {
      switch (type) {
         case Valtype.i32: {
            switch (size_bytes) {
               case 1: {
                  return this.emit_op(signed ? Opcodes.i32_load8_s : Opcodes.i32_load8_u, align, offset);
               }

               case 2: {
                  return this.emit_op(signed ? Opcodes.i32_load16_s : Opcodes.i32_load16_u, align, offset);
               }

               case 4: {
                  return this.emit_op(Opcodes.i32_load, align, offset);
               }
            }

            break;
         }

         case Valtype.i64: {
            switch (size_bytes) {
               case 1: {
                  return this.emit_op(signed ? Opcodes.i64_load8_s : Opcodes.i64_load8_u, align, offset);
               }

               case 2: {
                  return this.emit_op(signed ? Opcodes.i64_load16_s : Opcodes.i64_load16_u, align, offset);
               }

               case 4: {
                  return this.emit_op(signed ? Opcodes.i64_load32_s : Opcodes.i64_load32_u, align, offset);
               }

               case 8: {
                  return this.emit_op(Opcodes.i64_load, align, offset);
               }
            }

            break;
         }

         case Valtype.f32: {
            if (size_bytes === 4) {
               return this.emit_op(Opcodes.f32_load, align, offset);
            }

            break;
         }

         case Valtype.f64: {
            if (size_bytes === 8) {
               return this.emit_op(Opcodes.f64_load, align, offset);
            }

            break;
         }
      }

      throw new Error(`lowering failure: cannot emit load for type '${Valtype[type]}' with size ${size_bytes}`);
   }


   emit_store(type: Valtype, align: number, offset: number): void {
      switch (type) {
         case Valtype.i32: {
            return this.emit_op(Opcodes.i32_store, align, offset);
         }

         case Valtype.i64: {
            return this.emit_op(Opcodes.i64_store, align, offset);
         }

         case Valtype.f32: {
            return this.emit_op(Opcodes.f32_store, align, offset);
         }

         case Valtype.f64: {
            return this.emit_op(Opcodes.f64_store, align, offset);
         }

         default: {
            throw new Error(`lowering failure: store not supported for type '${Valtype[type]}'`);
         }
      }
   }

   emit_store_n(
      type: Valtype,
      size_bytes: number,
      align: number,
      offset: number
   ): void {
      switch (type) {
         case Valtype.i32: {
            switch (size_bytes) {
               case 1: {
                  return this.emit_op(Opcodes.i32_store8, align, offset);
               }

               case 2: {
                  return this.emit_op(Opcodes.i32_store16, align, offset);
               }

               case 4: {
                  return this.emit_op(Opcodes.i32_store, align, offset);
               }
            }

            break;
         }

         case Valtype.i64: {
            switch (size_bytes) {
               case 1: {
                  return this.emit_op(Opcodes.i64_store8, align, offset);
               }

               case 2: {
                  return this.emit_op(Opcodes.i64_store16, align, offset);
               }

               case 4: {
                  return this.emit_op(Opcodes.i64_store32, align, offset);
               }

               case 8: {
                  return this.emit_op(Opcodes.i64_store, align, offset);
               }
            }

            break;
         }

         case Valtype.f32: {
            if (size_bytes === 4) {
               return this.emit_op(Opcodes.f32_store, align, offset);
            }

            break;
         }

         case Valtype.f64: {
            if (size_bytes === 8) {
               return this.emit_op(Opcodes.f64_store, align, offset);
            }

            break;
         }
      }

      throw new Error(`lowering failure: cannot emit store for type '${Valtype[type]}' with size ${size_bytes}`);
   }

   emit_ref_func(func_index: number): void {
      this.declared_functions.add(func_index);
      this.emit_op(Opcodes.ref_func, func_index);
   }

   reset(): void {
      this.functions = [];
      this.imports = [];
      this.exports = [];
      this.globals = [];
      this.signatures = [];
      this.tables = [];
      this.data_segments = [];
      this.signature_map.clear();
      this.declared_functions.clear();
      this.current_function = undefined;
      this.memory_config = undefined;
      this.start_function_index = undefined;
   }

   get_bytecode(): Uint8Array {
      const encoder = new WasmEncoder();

      const import_count = this.imports.length;

      const hot_funcs: { func: FunctionBody, old_idx: number; }[] = [];
      const cold_funcs: { func: FunctionBody, old_idx: number; }[] = [];

      for (let i = 0; i < this.functions.length; i++) {
         const f = this.functions[i]!;

         if (f.is_cold) {
            cold_funcs.push({
               func: f,
               old_idx: i + import_count
            });
         } else {
            hot_funcs.push({
               func: f,
               old_idx: i + import_count
            });
         }
      }

      const reordered_entries = [...hot_funcs, ...cold_funcs];
      const new_functions = reordered_entries.map(e => e.func);

      const old_to_new_idx = new Map<number, number>();

      for (let i = 0; i < reordered_entries.length; i++) {
         old_to_new_idx.set(reordered_entries[i]!.old_idx, i + import_count);
      }

      const remap_instr = (inst: WasmInstruction) => {
         switch (inst.opcode) {
            case Opcodes.call:
            case Opcodes.return_call:
            case Opcodes.ref_func: {
               const old = inst.immediates[0] as number;

               if (old >= import_count) {
                  const mapped = old_to_new_idx.get(old);

                  if (mapped != null) {
                     inst.immediates[0] = mapped;
                  }
               }

               break;
            }

            default: {
               if (inst.metadata?.kind === 'func_idx_ref') {
                  const old = inst.immediates[0] as number;

                  if (old >= import_count) {
                     const mapped = old_to_new_idx.get(old);

                     if (mapped != null) {
                        inst.immediates[0] = mapped;
                     }
                  }
               }

               break;
            }
         }
      };

      for (const f of new_functions) {
         for (const inst of f.instructions) {
            remap_instr(inst);
         }
      }

      for (const exp of this.exports) {
         if (exp.kind === 'func') {
            const mapped = old_to_new_idx.get(exp.index);

            if (mapped != null) {
               exp.index = mapped;
            }
         }
      }

      const new_declared = new Set<number>();

      for (const idx of this.declared_functions) {
         const mapped = old_to_new_idx.get(idx);

         new_declared.add(mapped ?? idx);
      }

      if (this.start_function_index != null) {
         const mapped = old_to_new_idx.get(this.start_function_index + import_count);

         if (mapped != null) {
            this.start_function_index = mapped - import_count;
         }
      }

      return encoder.encode({
         functions: new_functions,
         imports: this.imports,
         exports: this.exports,
         globals: this.globals,
         tables: this.tables,
         data_segments: this.data_segments,
         types: this.signatures,
         declared_functions: Array.from(new_declared),
         memory_config: this.memory_config,
         start_function_index: this.start_function_index
      });
   }
}