'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/utilities.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype, Opcodes, unpack_typed_ref, is_funcref_type } from '@eldritch-engine/type-utils/montenegro/wasm';
import type { IMontenegroContext } from '@eldritch-engine/type-utils/montenegro/context';
import { MontenegroCompilerError } from '@eldritch-engine/type-utils/montenegro/errors';

import { IntrinsicSignature, OPCODE_SIGNATURES } from '@self/analyzer/handlers/intrinsics/index';

import { TypeMismatchError } from '@self/diagnostics/errors/types';

export function try_handle_aot_file_marker(
   ctx: IMontenegroContext,
   //
   item: swc.ModuleItem
): boolean {
   if (
      item.type === 'ExpressionStatement'
      && item.expression.type === 'StringLiteral'
      && item.expression.value.startsWith('__AOT_FILE__:')
   ) {
      const parts = item.expression.value.split(':');
      const file_path = parts[1]!;
      const ast_offset = Number(parts[2]!);

      const source = ctx.file_source_contents.get(file_path);

      if (source == null) {
         throw new MontenegroCompilerError(`internal error: source code for file '${file_path}' not found in compilation context`, file_path);
      }

      ctx.file_path = file_path;
      ctx.ast_start_offset = ast_offset;
      ctx.source_code = source;

      return true;
   }

   return false;
}

export function emit_truthy_check(
   visitor: IMontenegroVisitor,
   //
   type: Valtype
): void {
   const emitter = visitor.ctx.emitter;

   switch (type) {
      case Valtype.i32: {
         emitter.emit_op(Opcodes.i32_eqz);
         emitter.emit_op(Opcodes.i32_eqz);

         break;
      }

      case Valtype.i64: {
         emitter.emit_op(Opcodes.i64_eqz);
         emitter.emit_op(Opcodes.i32_eqz);

         break;
      }

      case Valtype.f32: {
         emitter.emit_const(0, Valtype.f32);
         emitter.emit_op(Opcodes.f32_ne);

         break;
      }

      case Valtype.f64: {
         emitter.emit_const(0, Valtype.f64);
         emitter.emit_op(Opcodes.f64_ne);

         break;
      }

      case Valtype.externref:
      case Valtype.structref:
      case Valtype.arrayref:
      case Valtype.funcref:
      case Valtype.anyref:
      case Valtype.eqref: {
         emitter.emit_op(Opcodes.ref_is_null);
         emitter.emit_op(Opcodes.i32_eqz);

         break;
      }

      default: {
         if (unpack_typed_ref(type)) {
            emitter.emit_op(Opcodes.ref_is_null);
            emitter.emit_op(Opcodes.i32_eqz);

            break;
         }

         emitter.emit_op(Opcodes.i32_eqz);
         emitter.emit_op(Opcodes.i32_eqz);

         break;
      }
   }
}

export function emit_default_value(
   visitor: IMontenegroVisitor,
   //
   type: Valtype
): void {
   const emitter = visitor.ctx.emitter;

   switch (type) {
      case Valtype.i32: {
         emitter.emit_const(0, Valtype.i32);

         break;
      }

      case Valtype.i64: {
         emitter.emit_const(0n, Valtype.i64);

         break;
      }

      case Valtype.f32: {
         emitter.emit_const(0, Valtype.f32);

         break;
      }

      case Valtype.f64: {
         emitter.emit_const(0, Valtype.f64);

         break;
      }

      case Valtype.v128: {
         emitter.emit_op(Opcodes.v128_const, new Uint8Array(16));

         break;
      }

      case Valtype.externref:
      case Valtype.anyref:
      case Valtype.funcref:
      case Valtype.structref:
      case Valtype.arrayref:
      case Valtype.eqref:
      case Valtype.exnref: {
         emitter.emit_op(Opcodes.ref_null, type);

         break;
      }

      default: {
         const unpacked = unpack_typed_ref(type);

         if (unpacked) {
            emitter.emit_op(Opcodes.ref_null, unpacked.index);
         } else {
            emitter.emit_const(0, Valtype.i32);
         }

         break;
      }
   }
}

export function has_side_effects(node: swc.Node): boolean {
   switch (node.type) {
      case 'CallExpression':
      case 'AssignmentExpression':
      case 'UpdateExpression': {
         return true;
      }

      case 'ParenthesisExpression': {
         const expr = node as swc.ParenthesisExpression;

         return has_side_effects(expr.expression);
      }

      case 'BinaryExpression': {
         const expr = node as swc.BinaryExpression;

         return has_side_effects(expr.left)
            || has_side_effects(expr.right);
      }

      case 'UnaryExpression': {
         const expr = node as swc.UnaryExpression;

         return has_side_effects(expr.argument);
      }

      case 'ConditionalExpression': {
         const expr = node as swc.ConditionalExpression;

         return has_side_effects(expr.test)
            || has_side_effects(expr.consequent)
            || has_side_effects(expr.alternate);
      }

      default: {
         return false;
      }
   }
}


export function emit_widening(
   visitor: IMontenegroVisitor,
   //
   source: Valtype,
   target: Valtype,
   //
   node: swc.Node
) {
   if (source === target) {
      return;
   }

   const is_ref_type = (t: Valtype) => {
      if (
         is_funcref_type(t)
         || t === Valtype.externref
         || t === Valtype.anyref
         || t === Valtype.eqref
         || t === Valtype.structref
         || t === Valtype.arrayref
         || t === Valtype.i31ref
         || t === Valtype.exnref
      ) {
         return true;
      }

      return !!unpack_typed_ref(t);
   };

   if (
      is_ref_type(source)
      && is_ref_type(target)
   ) {
      const source_unpacked = unpack_typed_ref(source);
      const target_unpacked = unpack_typed_ref(target);

      if (
         !source_unpacked
         && target_unpacked
      ) {
         visitor.ctx.emitter.emit_op(Opcodes.ref_cast, target_unpacked.index);

         return;
      }

      if (
         source_unpacked
         && !target_unpacked
      ) {
         return;
      }

      if (
         source_unpacked
         && target_unpacked
         && source_unpacked.index !== target_unpacked.index
      ) {
         visitor.ctx.emitter.emit_op(Opcodes.ref_cast, target_unpacked.index);
         return;
      }

      return;
   }

   switch (source) {
      case Valtype.i32: {
         switch (target) {
            case Valtype.i64: {
               visitor.ctx.emitter.emit_op(Opcodes.i64_extend_i32_s);

               break;
            }

            case Valtype.f32: {
               visitor.ctx.emitter.emit_op(Opcodes.f32_convert_i32_s);

               break;
            }

            case Valtype.f64: {
               visitor.ctx.emitter.emit_op(Opcodes.f64_convert_i32_s);

               break;
            }

            default: {
               // @ts-expect-error - span
               visitor.ctx.raise(new TypeMismatchError(visitor.ctx, node.span, target, source));

               break;
            }
         }

         break;
      }

      case Valtype.i64: {
         switch (target) {
            case Valtype.f64: {
               visitor.ctx.emitter.emit_op(Opcodes.f64_convert_i64_s);

               break;
            }

            case Valtype.i32: {
               visitor.ctx.emitter.emit_op(Opcodes.i32_wrap_i64);

               break;
            }

            default: {
               // @ts-expect-error - span
               visitor.ctx.raise(new TypeMismatchError(visitor.ctx, node.span, target, source));

               break;
            }
         }

         break;
      }

      case Valtype.f32: {
         switch (target) {
            case Valtype.f64: {
               visitor.ctx.emitter.emit_op(Opcodes.f64_promote_f32);

               break;
            }

            default: {
               // @ts-expect-error - span
               visitor.ctx.raise(new TypeMismatchError(visitor.ctx, node.span, target, source));

               break;
            }
         }

         break;
      }

      case Valtype.f64: {
         switch (target) {
            case Valtype.i32: {
               visitor.ctx.emitter.emit_op(Opcodes.i32_trunc_f64_s);

               break;
            }

            case Valtype.f32: {
               visitor.ctx.emitter.emit_op(Opcodes.f32_demote_f64);

               break;
            }

            default: {
               // @ts-expect-error - span
               visitor.ctx.raise(new TypeMismatchError(visitor.ctx, node.span, target, source));

               break;
            }
         }

         break;
      }

      default: {
         // @ts-expect-error - span
         visitor.ctx.raise(new TypeMismatchError(visitor.ctx, node.span, target, source));

         break;
      }
   }
}

export function get_wider_type(
   t1: Valtype,
   t2: Valtype
): Valtype {
   const ranks = {
      [Valtype.i32]: 0,
      [Valtype.i64]: 1,
      [Valtype.f32]: 2,
      [Valtype.f64]: 3,
      [Valtype.v128]: 4,
      [Valtype.funcref]: 5,
      [Valtype.externref]: 6
   };

   return (ranks[t1 as keyof typeof ranks] > ranks[t2 as keyof typeof ranks])
      ? t1
      : t2;
}

export function get_callee_name(
   callee: swc.Expression | swc.Super | swc.Import
): string | undefined {
   if (callee.type === 'Identifier') {
      return callee.value;
   }

   if (callee.type === 'MemberExpression') {
      if (
         callee.object.type === 'Identifier'
         && callee.property.type === 'Identifier'
      ) {
         return `${callee.object.value}.${callee.property.value}`;
      }
   }

   return;
}

export function get_valtype_name(
   value: number
): string {
   return `Valtype.${Valtype[value]}`;
}

export function valtype_to_string(type: Valtype): string {
   return Valtype[type] || 'i32';
}

export function get_immediate_labels(
   opcode: Opcodes
): string[] {
   const sig = OPCODE_SIGNATURES[opcode] ?? IntrinsicSignature.None;

   switch (sig) {
      case IntrinsicSignature.MemArg: {
         return ['align', 'offset', 'lane'];
      }

      case IntrinsicSignature.LaneIndex: {
         return ['lane'];
      }

      case IntrinsicSignature.Shuffle: {
         return ['mask'];
      }

      case IntrinsicSignature.Const1: {
         return ['value'];
      }

      case IntrinsicSignature.ConstV128: {
         return ['bytes'];
      }

      case IntrinsicSignature.Block: {
         return ['block_type'];
      }

      case IntrinsicSignature.Index1: {
         switch (opcode) {
            case Opcodes.local_get:
            case Opcodes.local_set:
            case Opcodes.local_tee: {
               return ['local_idx'];
            }

            case Opcodes.global_get:
            case Opcodes.global_set: {
               return ['global_idx'];
            }

            case Opcodes.call:
            case Opcodes.return_call: {
               return ['func_idx'];
            }

            case Opcodes.br:
            case Opcodes.br_if: {
               return ['label_idx'];
            }

            default: {
               return ['index'];
            }
         }
      }

      case IntrinsicSignature.Index2: {
         return ['idx1', 'idx2'];
      }

      case IntrinsicSignature.Index3: {
         return ['idx1', 'idx2', 'idx3'];
      }

      case IntrinsicSignature.BrTable: {
         return ['labels', 'default_label'];
      }

      case IntrinsicSignature.MemInit: {
         return ['data_idx', 'zero'];
      }

      case IntrinsicSignature.TableCopy: {
         return ['dst_table', 'src_table'];
      }

      case IntrinsicSignature.TableInit: {
         return ['elem_idx', 'table_idx'];
      }

      default: {
         return [];
      }
   }
}