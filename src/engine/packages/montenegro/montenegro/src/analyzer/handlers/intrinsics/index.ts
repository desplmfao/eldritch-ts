'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/intrinsics/index.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Opcodes, Valtype } from '@eldritch-engine/type-utils/montenegro/wasm';
import { InternalCompilerError } from '@self/diagnostics/errors/internal';

import { TypeMismatchError } from '@self/diagnostics/errors/types';

export type ImmediateValue = number | boolean | bigint | number[] | Uint8Array;

export enum IntrinsicSignature {
   None,            // (operands...)
   MemArg,          // (align, offset, operands...)
   LaneIndex,       // (lane_index, operands...)
   Shuffle,         // (lane_indices[], operands...)
   Const1,          // (value)
   ConstV128,       // (bytes[])
   Block,           // (block_type)
   Index1,          // (index, operands...) -> br, call, etc
   Index2,          // (idx1, idx2, operands...) -> call_indirect
   Index3,          // (idx1, idx2, idx3, operands...) -> br_on_cast
   BrTable,        // (labels[], default_label, operand)
   MemInit,        // (data_idx, 0, operands...)
   MemCopyFill,    // (0, operands...)
   TableCopy,      // (dst_table, src_table, operands...)
   TableInit       // (elem_idx, table_idx, operands...)
}

export const OPCODE_SIGNATURES: Partial<Record<Opcodes, IntrinsicSignature>> = {
   [Opcodes.block]: IntrinsicSignature.Block,
   [Opcodes.loop]: IntrinsicSignature.Block,
   [Opcodes.if]: IntrinsicSignature.Block,

   [Opcodes.br]: IntrinsicSignature.Index1,
   [Opcodes.br_if]: IntrinsicSignature.Index1,
   [Opcodes.call]: IntrinsicSignature.Index1,
   [Opcodes.call_ref]: IntrinsicSignature.Index1,
   [Opcodes.return_call]: IntrinsicSignature.Index1,
   [Opcodes.return_call_ref]: IntrinsicSignature.Index1,

   [Opcodes.local_get]: IntrinsicSignature.Index1,
   [Opcodes.local_set]: IntrinsicSignature.Index1,
   [Opcodes.local_tee]: IntrinsicSignature.Index1,
   [Opcodes.global_get]: IntrinsicSignature.Index1,
   [Opcodes.global_set]: IntrinsicSignature.Index1,
   [Opcodes.table_get]: IntrinsicSignature.Index1,
   [Opcodes.table_set]: IntrinsicSignature.Index1,
   [Opcodes.elem_drop]: IntrinsicSignature.Index1,
   [Opcodes.data_drop]: IntrinsicSignature.Index1,
   [Opcodes.table_grow]: IntrinsicSignature.Index1,
   [Opcodes.table_size]: IntrinsicSignature.Index1,
   [Opcodes.table_fill]: IntrinsicSignature.Index1,

   [Opcodes.br_table]: IntrinsicSignature.BrTable,
   [Opcodes.call_indirect]: IntrinsicSignature.Index2,
   [Opcodes.return_call_indirect]: IntrinsicSignature.Index2,

   [Opcodes.i32_const]: IntrinsicSignature.Const1,
   [Opcodes.i64_const]: IntrinsicSignature.Const1,
   [Opcodes.f32_const]: IntrinsicSignature.Const1,
   [Opcodes.f64_const]: IntrinsicSignature.Const1,
   [Opcodes.v128_const]: IntrinsicSignature.ConstV128,

   [Opcodes.i8x16_extract_lane_s]: IntrinsicSignature.LaneIndex,
   [Opcodes.i8x16_extract_lane_u]: IntrinsicSignature.LaneIndex,
   [Opcodes.i8x16_replace_lane]: IntrinsicSignature.LaneIndex,
   [Opcodes.i16x8_extract_lane_s]: IntrinsicSignature.LaneIndex,
   [Opcodes.i16x8_extract_lane_u]: IntrinsicSignature.LaneIndex,
   [Opcodes.i16x8_replace_lane]: IntrinsicSignature.LaneIndex,
   [Opcodes.i32x4_extract_lane]: IntrinsicSignature.LaneIndex,
   [Opcodes.i32x4_replace_lane]: IntrinsicSignature.LaneIndex,
   [Opcodes.i64x2_extract_lane]: IntrinsicSignature.LaneIndex,
   [Opcodes.i64x2_replace_lane]: IntrinsicSignature.LaneIndex,
   [Opcodes.f32x4_extract_lane]: IntrinsicSignature.LaneIndex,
   [Opcodes.f32x4_replace_lane]: IntrinsicSignature.LaneIndex,
   [Opcodes.f64x2_extract_lane]: IntrinsicSignature.LaneIndex,
   [Opcodes.f64x2_replace_lane]: IntrinsicSignature.LaneIndex,

   [Opcodes.v128_load8_lane]: IntrinsicSignature.MemArg, // MemArg + Lane
   [Opcodes.v128_load16_lane]: IntrinsicSignature.MemArg,
   [Opcodes.v128_load32_lane]: IntrinsicSignature.MemArg,
   [Opcodes.v128_load64_lane]: IntrinsicSignature.MemArg,
   [Opcodes.v128_store8_lane]: IntrinsicSignature.MemArg,
   [Opcodes.v128_store16_lane]: IntrinsicSignature.MemArg,
   [Opcodes.v128_store32_lane]: IntrinsicSignature.MemArg,
   [Opcodes.v128_store64_lane]: IntrinsicSignature.MemArg,

   [Opcodes.i8x16_shuffle]: IntrinsicSignature.Shuffle,

   [Opcodes.memory_init]: IntrinsicSignature.MemInit,
   [Opcodes.memory_copy]: IntrinsicSignature.MemCopyFill,
   [Opcodes.memory_fill]: IntrinsicSignature.MemCopyFill,
   [Opcodes.table_copy]: IntrinsicSignature.TableCopy,
   [Opcodes.table_init]: IntrinsicSignature.TableInit,

   [Opcodes.struct_new]: IntrinsicSignature.Index1,
   [Opcodes.struct_new_default]: IntrinsicSignature.Index1,
   [Opcodes.struct_get]: IntrinsicSignature.Index2,
   [Opcodes.struct_get_s]: IntrinsicSignature.Index2,
   [Opcodes.struct_get_u]: IntrinsicSignature.Index2,
   [Opcodes.struct_set]: IntrinsicSignature.Index2,
   [Opcodes.array_new]: IntrinsicSignature.Index1,
   [Opcodes.array_new_default]: IntrinsicSignature.Index1,
   [Opcodes.array_new_fixed]: IntrinsicSignature.Index2,
   [Opcodes.array_new_data]: IntrinsicSignature.Index2,
   [Opcodes.array_new_elem]: IntrinsicSignature.Index2,
   [Opcodes.array_get]: IntrinsicSignature.Index1,
   [Opcodes.array_get_s]: IntrinsicSignature.Index1,
   [Opcodes.array_get_u]: IntrinsicSignature.Index1,
   [Opcodes.array_set]: IntrinsicSignature.Index1,
   [Opcodes.array_fill]: IntrinsicSignature.Index1,
   [Opcodes.array_copy]: IntrinsicSignature.Index2,
   [Opcodes.array_init_data]: IntrinsicSignature.Index2,
   [Opcodes.array_init_elem]: IntrinsicSignature.Index2,
   [Opcodes.ref_test]: IntrinsicSignature.Index1,
   [Opcodes.ref_cast]: IntrinsicSignature.Index1,
   [Opcodes.br_on_cast]: IntrinsicSignature.Index3,
   [Opcodes.br_on_cast_fail]: IntrinsicSignature.Index3,
   [Opcodes.throw]: IntrinsicSignature.Index1,
} as const;

export const MEM_OPS = [
   Opcodes.i32_load, Opcodes.i64_load, Opcodes.f32_load, Opcodes.f64_load,
   Opcodes.i32_load8_s, Opcodes.i32_load8_u, Opcodes.i32_load16_s, Opcodes.i32_load16_u,
   Opcodes.i64_load8_s, Opcodes.i64_load8_u, Opcodes.i64_load16_s, Opcodes.i64_load16_u,
   Opcodes.i64_load32_s, Opcodes.i64_load32_u,
   Opcodes.i32_store, Opcodes.i64_store, Opcodes.f32_store, Opcodes.f64_store,
   Opcodes.i32_store8, Opcodes.i32_store16, Opcodes.i64_store8, Opcodes.i64_store16, Opcodes.i64_store32,
   Opcodes.v128_load, Opcodes.v128_load_8x8_s, Opcodes.v128_load_8x8_u,
   Opcodes.v128_load_16x4_s, Opcodes.v128_load_16x4_u, Opcodes.v128_load_32x2_s, Opcodes.v128_load_32x2_u,
   Opcodes.v128_load8_splat, Opcodes.v128_load16_splat, Opcodes.v128_load32_splat, Opcodes.v128_load64_splat,
   Opcodes.v128_load32_zero, Opcodes.v128_load64_zero,
   Opcodes.v128_store,
   Opcodes.i32_atomic_load, Opcodes.i64_atomic_load, Opcodes.i32_atomic_load8_u, Opcodes.i32_atomic_load16_u,
   Opcodes.i64_atomic_load8_u, Opcodes.i64_atomic_load16_u, Opcodes.i64_atomic_load32_u,
   Opcodes.i32_atomic_store, Opcodes.i64_atomic_store, Opcodes.i32_atomic_store8, Opcodes.i32_atomic_store16,
   Opcodes.i64_atomic_store8, Opcodes.i64_atomic_store16, Opcodes.i64_atomic_store32,
   Opcodes.i32_atomic_rmw_add, Opcodes.i64_atomic_rmw_add, Opcodes.i32_atomic_rmw8_add_u, Opcodes.i32_atomic_rmw16_add_u,
   Opcodes.i64_atomic_rmw8_add_u, Opcodes.i64_atomic_rmw16_add_u, Opcodes.i64_atomic_rmw32_add_u,
   Opcodes.i32_atomic_rmw_sub, Opcodes.i64_atomic_rmw_sub, Opcodes.i32_atomic_rmw8_sub_u, Opcodes.i32_atomic_rmw16_sub_u,
   Opcodes.i64_atomic_rmw8_sub_u, Opcodes.i64_atomic_rmw16_sub_u, Opcodes.i64_atomic_rmw32_sub_u,
   Opcodes.i32_atomic_rmw_and, Opcodes.i64_atomic_rmw_and, Opcodes.i32_atomic_rmw8_and_u, Opcodes.i32_atomic_rmw16_and_u,
   Opcodes.i64_atomic_rmw8_and_u, Opcodes.i64_atomic_rmw16_and_u, Opcodes.i64_atomic_rmw32_and_u,
   Opcodes.i32_atomic_rmw_or, Opcodes.i64_atomic_rmw_or, Opcodes.i32_atomic_rmw8_or_u, Opcodes.i32_atomic_rmw16_or_u,
   Opcodes.i64_atomic_rmw8_or_u, Opcodes.i64_atomic_rmw16_or_u, Opcodes.i64_atomic_rmw32_or_u,
   Opcodes.i32_atomic_rmw_xor, Opcodes.i64_atomic_rmw_xor, Opcodes.i32_atomic_rmw8_xor_u, Opcodes.i32_atomic_rmw16_xor_u,
   Opcodes.i64_atomic_rmw8_xor_u, Opcodes.i64_atomic_rmw16_xor_u, Opcodes.i64_atomic_rmw32_xor_u,
   Opcodes.i32_atomic_rmw_xchg, Opcodes.i64_atomic_rmw_xchg, Opcodes.i32_atomic_rmw8_xchg_u, Opcodes.i32_atomic_rmw16_xchg_u,
   Opcodes.i64_atomic_rmw8_xchg_u, Opcodes.i64_atomic_rmw16_xchg_u, Opcodes.i64_atomic_rmw32_xchg_u,
   Opcodes.i32_atomic_rmw_cmpxchg, Opcodes.i64_atomic_rmw_cmpxchg, Opcodes.i32_atomic_rmw8_cmpxchg_u, Opcodes.i32_atomic_rmw16_cmpxchg_u,
   Opcodes.i64_atomic_rmw8_cmpxchg_u, Opcodes.i64_atomic_rmw16_cmpxchg_u, Opcodes.i64_atomic_rmw32_cmpxchg_u,
   Opcodes.memory_atomic_notify, Opcodes.memory_atomic_wait32, Opcodes.memory_atomic_wait64
] as const;

for (const op of MEM_OPS) {
   OPCODE_SIGNATURES[op] = IntrinsicSignature.MemArg;
}

export function extract_literal_number(
   visitor: IMontenegroVisitor,
   //
   node: swc.Expression,
   //
   name: string
): number {
   if (node.type !== 'NumericLiteral') {
      visitor.ctx.raise(new TypeMismatchError(visitor.ctx, (node as swc.CallExpression).span, 'numeric literal', 'expression'));

      return 0;
   }

   return node.value;
}

export function extract_literal_array(
   visitor: IMontenegroVisitor,
   //
   node: swc.Expression,
   //
   name: string
): number[] {
   if (node.type !== 'ArrayExpression') {
      visitor.ctx.raise(new TypeMismatchError(visitor.ctx, (node as swc.CallExpression).span, 'array literal', 'expression'));

      return [];
   }

   return node.elements
      .map((e) => {
         if (
            !e
            || e.spread
            || e.expression.type !== 'NumericLiteral'
         ) {
            visitor.ctx.raise(new TypeMismatchError(visitor.ctx, (e?.expression as swc.CallExpression)?.span ?? node.span, 'numeric literal', 'expression'));

            return 0;
         }

         return e.expression.value;
      }
      );
}

export function infer_result_type(
   op_name: string,
   opcode: Opcodes
): Valtype | undefined {
   if (
      op_name.endsWith('_eq') || op_name.endsWith('_ne')
      || op_name.endsWith('_lt') || op_name.endsWith('_gt')
      || op_name.endsWith('_le') || op_name.endsWith('_ge')
      || op_name.endsWith('_lt_s') || op_name.endsWith('_gt_s')
      || op_name.endsWith('_le_s') || op_name.endsWith('_ge_s')
      || op_name.endsWith('_lt_u') || op_name.endsWith('_gt_u')
      || op_name.endsWith('_le_u') || op_name.endsWith('_ge_u')
      || op_name.endsWith('_eqz')
   ) {
      if (
         op_name.startsWith('v128')
         || op_name.includes('x16')
         || op_name.includes('x8')
         || op_name.includes('x4')
         || op_name.includes('x2')
      ) {
         return Valtype.v128;
      }

      return Valtype.i32;
   }

   if (op_name.includes('store')) {
      return;
   }

   if (
      opcode === Opcodes.br
      || opcode === Opcodes.br_if
      || opcode === Opcodes.br_table
      || opcode === Opcodes.return
      || opcode === Opcodes.unreachable
      || opcode === Opcodes.nop
      || opcode === Opcodes.drop
      || opcode === Opcodes.memory_copy
      || opcode === Opcodes.memory_fill
      || opcode === Opcodes.memory_init
   ) {
      return;
   }

   if (op_name.startsWith('i32')) {
      return Valtype.i32;
   }

   if (op_name.startsWith('i64')) {
      return Valtype.i64;
   }

   if (op_name.startsWith('f32')) {
      return Valtype.f32;
   }

   if (op_name.startsWith('f64')) {
      return Valtype.f64;
   }

   if (op_name.startsWith('v128')) {
      return Valtype.v128;
   }

   if (op_name.startsWith('memory_grow')) {
      return Valtype.i32;
   }

   if (op_name.startsWith('memory_size')) {
      return Valtype.i32;
   }

   return;
}

export function get_expected_imm_count(
   sig: IntrinsicSignature,
   //
   op_name: string
): number {
   switch (sig) {
      case IntrinsicSignature.MemArg: {
         return op_name.includes('lane') ? 3 : 2;
      }

      case IntrinsicSignature.LaneIndex:
      case IntrinsicSignature.Shuffle:
      case IntrinsicSignature.Const1:
      case IntrinsicSignature.ConstV128:
      case IntrinsicSignature.Block:
      case IntrinsicSignature.Index1:
      case IntrinsicSignature.MemCopyFill: {
         return 1;
      }

      case IntrinsicSignature.Index2:
      case IntrinsicSignature.BrTable:
      case IntrinsicSignature.MemInit:
      case IntrinsicSignature.TableCopy:
      case IntrinsicSignature.TableInit: {
         return 2;
      }

      case IntrinsicSignature.Index3: {
         return 3;
      }

      default: {
         return 0;
      }
   }
}

export function handle_wasm_intrinsic(
   visitor: IMontenegroVisitor,
   //
   node: swc.CallExpression,
   //
   callee_name: string
): boolean {
   let op_name = callee_name.substring(7); // remove __wasm_

   if (
      node.typeArguments
      && node.typeArguments.params.length > 0
   ) {
      const type_node = node.typeArguments.params[0];
      const ts_type = visitor.z_$unwrap_type(type_node).trim();
      const wasm_type = visitor.ctx.resolve_wasm_type(ts_type, node);

      if (wasm_type != null) {
         let prefix = Valtype[wasm_type];
         let suffix = '';

         if (
            op_name === 'load'
            || op_name === 'store'
         ) {
            switch (ts_type) {
               case 'u8': {
                  suffix = '8_u';

                  break;
               }

               case 'i8': {
                  suffix = '8_s';

                  break;
               }

               case 'u16': {
                  suffix = '16_u';

                  break;
               }

               case 'i16': {
                  suffix = '16_s';

                  break;
               }

               case 'u32': {
                  if (wasm_type === Valtype.i64) {
                     suffix = '32_u';
                  }

                  break;
               }

               case 'i32': {
                  if (wasm_type === Valtype.i64) {
                     suffix = '32_s';
                  }

                  break;
               }
            }
         } else if (
            [
               'div',
               'rem',
               'shr',
               'lt',
               'gt',
               'le',
               'ge'
            ].includes(op_name)
         ) {
            if (
               wasm_type === Valtype.i32
               || wasm_type === Valtype.i64
            ) {
               const is_signed = !ts_type.startsWith('u')
                  && ts_type !== 'bool'
                  && ts_type !== 'boolean';

               if (is_signed) {
                  suffix = '_s';
               } else {
                  suffix = '_u';
               }
            }
         } else if (
            op_name === 'convert'
            && node.typeArguments.params.length === 2
         ) {
            const second_type_node = node.typeArguments.params[1];
            const second_ts_type = visitor.z_$unwrap_type(second_type_node).trim();

            const is_signed = !second_ts_type.startsWith('u')
               && second_ts_type !== 'bool'
               && second_ts_type !== 'boolean';

            const second_wasm_type = visitor.ctx.resolve_wasm_type(second_ts_type, node);

            if (second_wasm_type != null) {
               suffix = `_${Valtype[second_wasm_type]}${is_signed ? '_s' : '_u'}`;
            }
         }

         const candidate = `${prefix}_${op_name}${suffix}`;

         if (Opcodes[candidate as keyof typeof Opcodes]) {
            op_name = candidate;
         }
      }
   }

   const opcode_value = Opcodes[op_name as keyof typeof Opcodes];

   if (opcode_value == null) {
      return false;
   }

   const opcode = opcode_value as Opcodes;
   const signature = OPCODE_SIGNATURES[opcode] ?? IntrinsicSignature.None;
   const args = node.arguments;

   const immediates: ImmediateValue[] = [];

   let operand_start_index = 0;

   try {
      switch (signature) {
         case IntrinsicSignature.MemArg: {
            const is_lane = op_name.includes('lane');

            const req_args = is_lane
               ? 3
               : 2;

            if (args.length < req_args) {
               visitor.ctx.raise(new InternalCompilerError(visitor.ctx, node.span, `'${callee_name}' requires '${req_args}' immediates`));

               break;
            }

            immediates.push(extract_literal_number(visitor, args[0]!.expression, 'align'));
            immediates.push(extract_literal_number(visitor, args[1]!.expression, 'offset'));

            operand_start_index = 2;

            if (is_lane) {
               immediates.push(extract_literal_number(visitor, args[2]!.expression, 'lane'));

               operand_start_index = 3;
            }

            break;
         }

         case IntrinsicSignature.LaneIndex: {
            if (args.length < 1) {
               visitor.ctx.raise(new InternalCompilerError(visitor.ctx, node.span, `'${callee_name}' requires lane index`));

               break;
            }

            immediates.push(extract_literal_number(visitor, args[0]!.expression, 'lane'));

            operand_start_index = 1;

            break;
         }

         case IntrinsicSignature.Shuffle: {
            if (args.length < 1) {
               visitor.ctx.raise(new InternalCompilerError(visitor.ctx, node.span, `'${callee_name}' requires shuffle mask`));

               break;
            }

            immediates.push(extract_literal_array(visitor, args[0]!.expression, 'mask'));

            operand_start_index = 1;

            break;
         }

         case IntrinsicSignature.Const1: {
            if (args.length < 1) {
               visitor.ctx.raise(new InternalCompilerError(visitor.ctx, node.span, `'${callee_name}' requires value`));

               break;
            }

            const val_node = args[0]!.expression;

            switch (val_node.type) {
               case 'NumericLiteral':
               case 'BooleanLiteral': {
                  immediates.push(val_node.value);

                  break;
               }

               case 'BigIntLiteral': {
                  immediates.push(BigInt(val_node.value));

                  break;
               }

               default: {
                  visitor.ctx.raise(new TypeMismatchError(visitor.ctx, (val_node as swc.CallExpression).span, 'literal', 'expression'));
               }
            }

            operand_start_index = 1;

            break;
         }

         case IntrinsicSignature.ConstV128: {
            if (args.length < 1) {
               visitor.ctx.raise(new InternalCompilerError(visitor.ctx, node.span, `'${callee_name}' requires bytes`));

               break;
            }

            immediates.push(extract_literal_array(visitor, args[0]!.expression, 'bytes'));

            operand_start_index = 1;

            break;
         }

         case IntrinsicSignature.Index1: {
            if (args.length < 1) {
               visitor.ctx.raise(new InternalCompilerError(visitor.ctx, node.span, `'${callee_name}' requires index`));

               break;
            }

            immediates.push(extract_literal_number(visitor, args[0]!.expression, 'index'));

            operand_start_index = 1;

            break;
         }

         case IntrinsicSignature.Index2: {
            if (args.length < 2) {
               visitor.ctx.raise(new InternalCompilerError(visitor.ctx, node.span, `'${callee_name}' requires 2 indices`));

               break;
            }

            immediates.push(extract_literal_number(visitor, args[0]!.expression, 'idx1'));
            immediates.push(extract_literal_number(visitor, args[1]!.expression, 'idx2'));

            operand_start_index = 2;

            break;
         }

         case IntrinsicSignature.Index3: {
            if (args.length < 3) {
               visitor.ctx.raise(new InternalCompilerError(visitor.ctx, node.span, `'${callee_name}' requires 3 indices`));

               break;
            }

            immediates.push(extract_literal_number(visitor, args[0]!.expression, 'idx1'));
            immediates.push(extract_literal_number(visitor, args[1]!.expression, 'idx2'));
            immediates.push(extract_literal_number(visitor, args[2]!.expression, 'idx3'));

            operand_start_index = 3;

            break;
         }

         case IntrinsicSignature.BrTable: {
            if (args.length < 2) {
               visitor.ctx.raise(new InternalCompilerError(visitor.ctx, node.span, `'${callee_name}' requires targets and default`));

               break;
            }

            immediates.push(extract_literal_array(visitor, args[0]!.expression, 'targets'));
            immediates.push(extract_literal_number(visitor, args[1]!.expression, 'default'));

            operand_start_index = 2;

            break;
         }

         case IntrinsicSignature.Block: {
            if (
               args.length > 0
               && args[0]!.expression.type === 'NumericLiteral'
            ) {
               immediates.push(args[0]!.expression.value);

               operand_start_index = 1;
            } else {
               immediates.push(0x40); // void
            }

            break;
         }

         case IntrinsicSignature.MemInit: {
            if (args.length < 1) {
               visitor.ctx.raise(new InternalCompilerError(visitor.ctx, node.span, `'${callee_name}' requires data_idx`));

               break;
            }

            immediates.push(extract_literal_number(visitor, args[0]!.expression, 'data_idx'));
            immediates.push(0);

            operand_start_index = 1;

            break;
         }

         case IntrinsicSignature.MemCopyFill: {
            if (opcode === Opcodes.memory_copy) {
               immediates.push(0);
               immediates.push(0);
            } else {
               immediates.push(0);
            }

            break;
         }

         case IntrinsicSignature.TableCopy: {
            if (args.length < 2) {
               visitor.ctx.raise(new InternalCompilerError(visitor.ctx, node.span, `'${callee_name}' requires dst and src table idx`));

               break;
            }

            immediates.push(extract_literal_number(visitor, args[0]!.expression, 'dst'));
            immediates.push(extract_literal_number(visitor, args[1]!.expression, 'src'));

            operand_start_index = 2;

            break;
         }

         case IntrinsicSignature.TableInit: {
            if (args.length < 2) {
               visitor.ctx.raise(new InternalCompilerError(visitor.ctx, node.span, `'${callee_name}' requires elem and table idx`));

               break;
            }

            immediates.push(extract_literal_number(visitor, args[0]!.expression, 'elem'));
            immediates.push(extract_literal_number(visitor, args[1]!.expression, 'table'));

            operand_start_index = 2;

            break;
         }
      }
   } catch (e) {
      visitor.ctx.raise(new InternalCompilerError(visitor.ctx, node.span, `intrinsic error: ${e instanceof Error ? e.message : String(e)}`));
   }

   for (let i = operand_start_index; i < args.length; i++) {
      visitor.visitExpression(args[i]!.expression);

      visitor.ctx.type_stack.pop();
   }

   // @ts-expect-error
   visitor.ctx.emitter.emit_op(opcode, ...immediates);

   let result_type = infer_result_type(op_name, opcode);

   if (
      result_type == null
      && node.typeArguments
      && node.typeArguments.params.length > 0
   ) {
      const type_node = node.typeArguments.params[0];
      const ts_type = visitor.z_$unwrap_type(type_node);

      result_type = visitor.ctx.resolve_wasm_type(ts_type, node);
   }

   if (result_type != null) {
      visitor.ctx.type_stack.push(result_type);
   }

   return true;
}