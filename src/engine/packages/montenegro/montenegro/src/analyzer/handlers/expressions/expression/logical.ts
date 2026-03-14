'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/expressions/expression/logical.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype, Opcodes } from '@eldritch-engine/type-utils/montenegro/wasm';

import { get_wider_type, emit_widening, emit_truthy_check } from '@self/analyzer/utilities';

import { ExpressionNoValueError } from '@self/diagnostics/errors/types';

export function handle_logical_expression(
   visitor: IMontenegroVisitor,
   //
   node: swc.BinaryExpression
): void {
   const op = node.operator;

   const is_and = op === '&&';
   const is_or = op === '||';
   const is_nullish = op === '??';

   const left_pred = visitor.z_$resolve_expression_type(node.left);
   const right_pred = visitor.z_$resolve_expression_type(node.right);
   const dominant_type = get_wider_type(left_pred, right_pred);

   const left_ts = visitor.z_$resolve_expression_ts_type(node.left);
   const resolved_left = visitor.ctx.resolver.resolve(left_ts, false, undefined, visitor.ctx.file_path);

   const is_nullish_compatible = (
      resolved_left.binary_type_info.is_ptr
      || resolved_left.binary_type_info.is_optional
      || resolved_left.binary_type_info.is_union
   );

   if (
      is_nullish
      && !is_nullish_compatible
      && [Valtype.i32, Valtype.i64, Valtype.f32, Valtype.f64].includes(left_pred)
   ) {
      visitor.visitExpression(node.left);
      return;
   }

   const temp_idx = visitor.ctx.local_index_counter++;
   visitor.ctx.emitter.add_local(dominant_type);

   visitor.visitExpression(node.left);
   const left_actual = visitor.ctx.type_stack.pop();

   if (left_actual == null) {
      visitor.ctx.raise(new ExpressionNoValueError(visitor.ctx, (node.left as swc.BinaryExpression).span, 'logical expression left operand'));
      visitor.ctx.type_stack.push(dominant_type);

      return;
   }

   emit_widening(visitor, left_actual, dominant_type, node.left);

   visitor.ctx.emitter.emit_op(Opcodes.local_tee, temp_idx);

   if (is_nullish) {
      if (dominant_type === Valtype.i32) {
         visitor.ctx.emitter.emit_op(Opcodes.i32_eqz);
      } else {
         visitor.ctx.emitter.emit_op(Opcodes.ref_is_null);
      }
   } else {
      emit_truthy_check(visitor, dominant_type);
   }

   if (is_and) {
      visitor.ctx.emitter.emit_op(Opcodes.if, dominant_type);
      visitor.visitExpression(node.right);

      const right_actual = visitor.ctx.type_stack.pop();

      if (right_actual == null) {
         visitor.ctx.raise(new ExpressionNoValueError(visitor.ctx, (node.right as swc.BinaryExpression).span, 'logical expression right operand'));
         visitor.ctx.emitter.emit_const(0, dominant_type);
      } else {
         emit_widening(visitor, right_actual, dominant_type, node.right);
      }

      visitor.ctx.emitter.emit_op(Opcodes.else);
      visitor.ctx.emitter.emit_op(Opcodes.local_get, temp_idx);
      visitor.ctx.emitter.emit_op(Opcodes.end);
   } else if (is_or) {
      visitor.ctx.emitter.emit_op(Opcodes.if, dominant_type);
      visitor.ctx.emitter.emit_op(Opcodes.local_get, temp_idx);
      visitor.ctx.emitter.emit_op(Opcodes.else);
      visitor.visitExpression(node.right);

      const right_actual = visitor.ctx.type_stack.pop();

      if (right_actual == null) {
         visitor.ctx.raise(new ExpressionNoValueError(visitor.ctx, (node.right as swc.BinaryExpression).span, 'logical expression right operand'));
         visitor.ctx.emitter.emit_const(0, dominant_type);
      } else {
         emit_widening(visitor, right_actual, dominant_type, node.right);
      }

      visitor.ctx.emitter.emit_op(Opcodes.end);
   } else if (is_nullish) {
      visitor.ctx.emitter.emit_op(Opcodes.if, dominant_type);
      visitor.visitExpression(node.right);

      const right_actual = visitor.ctx.type_stack.pop();

      if (right_actual == null) {
         visitor.ctx.raise(new ExpressionNoValueError(visitor.ctx, (node.right as swc.BinaryExpression).span, 'logical expression right operand'));
         visitor.ctx.emitter.emit_const(0, dominant_type);
      } else {
         emit_widening(visitor, right_actual, dominant_type, node.right);
      }

      visitor.ctx.emitter.emit_op(Opcodes.else);
      visitor.ctx.emitter.emit_op(Opcodes.local_get, temp_idx);
      visitor.ctx.emitter.emit_op(Opcodes.end);
   }

   visitor.ctx.type_stack.push(dominant_type);
}