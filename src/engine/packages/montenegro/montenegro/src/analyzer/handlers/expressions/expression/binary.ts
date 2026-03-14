'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/expressions/expression/binary.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype } from '@eldritch-engine/type-utils/montenegro/wasm';

import { emit_widening, get_wider_type } from '@self/analyzer/utilities';

import { emit_binary_op } from '@self/analyzer/handlers/expressions/utilities';
import { StackUnderflowError } from '@self/diagnostics/errors/internal';
import { UnsupportedOperationError } from '@self/diagnostics/errors/access';

export function handle_binary_expression(
   visitor: IMontenegroVisitor,
   //
   node: swc.BinaryExpression,
   //
   hint?: Valtype
): void {
   let left_hint = hint;
   let right_hint = hint;

   const left_is_literal = ['NumericLiteral', 'BooleanLiteral', 'BigIntLiteral'].includes(node.left.type);
   const right_is_literal = ['NumericLiteral', 'BooleanLiteral', 'BigIntLiteral'].includes(node.right.type);

   if (!left_is_literal) {
      left_hint = visitor.z_$resolve_expression_type(node.left);
      right_hint = right_hint ?? left_hint;
   }

   if (!right_is_literal) {
      right_hint = visitor.z_$resolve_expression_type(node.right);
      left_hint = left_hint ?? right_hint;
   }

   visitor.visitExpressionHinted(node.left, left_hint);
   visitor.visitExpressionHinted(node.right, right_hint);

   const r_type = visitor.ctx.type_stack.pop();
   const l_type = visitor.ctx.type_stack.pop();

   if (
      l_type == null
      || r_type == null
   ) {
      visitor.ctx.raise(new StackUnderflowError(visitor.ctx, node.span, 'binary expression'));
      visitor.ctx.type_stack.push(Valtype.i32);

      return;
   }

   const dominant_type = get_wider_type(l_type, r_type);
   emit_widening(visitor, l_type, dominant_type, node);
   emit_widening(visitor, r_type, dominant_type, node);

   if (['<', '<=', '>', '>=', '==', '===', '!=', '!=='].includes(node.operator)) {
      switch (node.operator) {
         case '<': {
            visitor.ctx.emitter.emit_lt(dominant_type);

            break;
         }

         case '<=': {
            visitor.ctx.emitter.emit_le(dominant_type);

            break;
         }

         case '>': {
            visitor.ctx.emitter.emit_gt(dominant_type);

            break;
         }

         case '>=': {
            visitor.ctx.emitter.emit_ge(dominant_type);

            break;
         }

         case '==':
         case '===': {
            visitor.ctx.emitter.emit_eq(dominant_type);

            break;
         }

         case '!=':
         case '!==': {
            visitor.ctx.emitter.emit_ne(dominant_type);

            break;
         }
      }

      visitor.ctx.type_stack.push(Valtype.i32);

      return;
   }

   try {
      emit_binary_op(visitor, node.operator, dominant_type, dominant_type === Valtype.v128);

      visitor.ctx.type_stack.push(dominant_type);
   } catch (e) {
      visitor.ctx.raise(new UnsupportedOperationError(visitor.ctx, node.span, (e as Error).message));
      visitor.ctx.type_stack.push(dominant_type);
   }
}