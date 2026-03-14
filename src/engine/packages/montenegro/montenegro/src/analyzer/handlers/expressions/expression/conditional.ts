'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/expressions/expression/conditional.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Opcodes, Valtype } from '@eldritch-engine/type-utils/montenegro/wasm';

import { get_wider_type, has_side_effects, emit_widening, emit_truthy_check } from '@self/analyzer/utilities';

import { ExpressionNoValueError, TypeMismatchError } from '@self/diagnostics/errors/types';

export function handle_conditional_expression(
   visitor: IMontenegroVisitor,
   //
   node: swc.ConditionalExpression
): void {
   const cons_type = visitor.z_$resolve_expression_type(node.consequent);
   const alt_type = visitor.z_$resolve_expression_type(node.alternate);

   if (
      (
         cons_type === Valtype.v128
         && alt_type !== Valtype.v128
      )
      || (
         alt_type === Valtype.v128
         && cons_type !== Valtype.v128
      )
   ) {
      visitor.ctx.raise(new TypeMismatchError(visitor.ctx, node.span, cons_type, alt_type));
      visitor.ctx.type_stack.push(Valtype.i32);

      return;
   }

   const dominant_type = get_wider_type(cons_type, alt_type);

   const use_select = !has_side_effects(node.consequent)
      && !has_side_effects(node.alternate);

   if (use_select) {
      visitor.visitExpression(node.consequent);

      const c_actual = visitor.ctx.type_stack.pop();

      if (c_actual == null) {
         visitor.ctx.raise(new ExpressionNoValueError(visitor.ctx, (node.consequent as swc.ConditionalExpression).span, 'conditional consequent'));
         visitor.ctx.emitter.emit_const(0, dominant_type);
      } else {
         emit_widening(visitor, c_actual, dominant_type, node.consequent);
      }

      visitor.visitExpression(node.alternate);

      const a_actual = visitor.ctx.type_stack.pop();

      if (a_actual == null) {
         visitor.ctx.raise(new ExpressionNoValueError(visitor.ctx, (node.alternate as swc.ConditionalExpression).span, 'conditional alternate'));
         visitor.ctx.emitter.emit_const(0, dominant_type);
      } else {
         emit_widening(visitor, a_actual, dominant_type, node.alternate);
      }

      visitor.visitExpression(node.test);

      const test_actual = visitor.ctx.type_stack.pop();

      if (test_actual == null) {
         visitor.ctx.raise(new ExpressionNoValueError(visitor.ctx, (node.test as swc.ConditionalExpression).span, 'conditional test'));
         visitor.ctx.emitter.emit_const(0, Valtype.i32);
      } else {
         emit_truthy_check(visitor, test_actual);
      }

      visitor.ctx.emitter.emit_op(Opcodes.select);
   } else {
      visitor.visitExpression(node.test);

      const test_actual = visitor.ctx.type_stack.pop();

      if (test_actual == null) {
         visitor.ctx.raise(new ExpressionNoValueError(visitor.ctx, (node.test as swc.ConditionalExpression).span, 'conditional test'));
         visitor.ctx.emitter.emit_const(0, Valtype.i32);
      } else {
         emit_truthy_check(visitor, test_actual);
      }

      visitor.ctx.emitter.emit_op(Opcodes.if, dominant_type);
      visitor.ctx.push_control_frame('transparent', false);
      visitor.visitExpression(node.consequent);

      const c_actual = visitor.ctx.type_stack.pop();

      if (c_actual == null) {
         visitor.ctx.raise(new ExpressionNoValueError(visitor.ctx, (node.consequent as swc.ConditionalExpression).span, 'conditional consequent'));
         visitor.ctx.emitter.emit_const(0, dominant_type);
      } else {
         emit_widening(visitor, c_actual, dominant_type, node.consequent);
      }

      visitor.ctx.emitter.emit_op(Opcodes.else);
      visitor.visitExpression(node.alternate);

      const a_actual = visitor.ctx.type_stack.pop();

      if (a_actual == null) {
         visitor.ctx.raise(new ExpressionNoValueError(visitor.ctx, (node.alternate as swc.ConditionalExpression).span, 'conditional alternate'));
         visitor.ctx.emitter.emit_const(0, dominant_type);
      } else {
         emit_widening(visitor, a_actual, dominant_type, node.alternate);
      }

      visitor.ctx.pop_control_frame();
      visitor.ctx.emitter.emit_op(Opcodes.end);
   }

   visitor.ctx.type_stack.push(dominant_type);
}