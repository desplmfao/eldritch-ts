'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/expressions/expression/unary.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype, Opcodes } from '@eldritch-engine/type-utils/montenegro/wasm';

import { StackUnderflowError } from '@self/diagnostics/errors/internal';
import { UnsupportedOperationError } from '@self/diagnostics/errors/access';

export function handle_unary_expression(
   visitor: IMontenegroVisitor,
   //
   node: swc.UnaryExpression,
   //
   hint?: Valtype
): swc.UnaryExpression {
   visitor.visitExpressionHinted(node.argument, hint);

   const type = visitor.ctx.type_stack.pop();

   if (type == null) {
      visitor.ctx.raise(new StackUnderflowError(visitor.ctx, node.span, 'unary expression'));
      visitor.ctx.type_stack.push(Valtype.i32);

      return node;
   }

   switch (node.operator) {
      case '!': {
         switch (type) {
            case Valtype.i32:
            case Valtype.i64: {
               visitor.ctx.emitter.emit_op(type === Valtype.i64 ? Opcodes.i64_eqz : Opcodes.i32_eqz);

               break;
            }

            case Valtype.f32: {
               visitor.ctx.emitter.emit_const(0, Valtype.f32);
               visitor.ctx.emitter.emit_op(Opcodes.f32_eq);

               break;
            }

            case Valtype.f64: {
               visitor.ctx.emitter.emit_const(0, Valtype.f64);
               visitor.ctx.emitter.emit_op(Opcodes.f64_eq);

               break;
            }

            default: {
               visitor.ctx.raise(new UnsupportedOperationError(visitor.ctx, node.span, 'logical not (!)', type));

               break;
            }
         }

         visitor.ctx.type_stack.push(Valtype.i32);

         break;
      }

      case '-': {
         switch (type) {
            case Valtype.f32: {
               visitor.ctx.emitter.emit_op(Opcodes.f32_neg); visitor.ctx.type_stack.push(Valtype.f32);

               break;
            }

            case Valtype.f64: {
               visitor.ctx.emitter.emit_op(Opcodes.f64_neg); visitor.ctx.type_stack.push(Valtype.f64);

               break;
            }

            case Valtype.i32: {
               visitor.ctx.emitter.emit_const(-1, Valtype.i32);
               visitor.ctx.emitter.emit_op(Opcodes.i32_mul);
               visitor.ctx.type_stack.push(Valtype.i32);

               break;
            }

            case Valtype.i64: {
               visitor.ctx.emitter.emit_const(-1n, Valtype.i64);
               visitor.ctx.emitter.emit_op(Opcodes.i64_mul);
               visitor.ctx.type_stack.push(Valtype.i64);

               break;
            }

            default: {
               visitor.ctx.raise(new UnsupportedOperationError(visitor.ctx, node.span, 'unary negation (-)', type));
               visitor.ctx.type_stack.push(type);

               break;
            }
         }

         break;
      }

      case '~': {
         if (![Valtype.i32, Valtype.i64].includes(type)) {
            visitor.ctx.raise(new UnsupportedOperationError(visitor.ctx, node.span, 'bitwise not (~)', type));
            visitor.ctx.type_stack.push(type);

            return node;
         }

         if (type === Valtype.i32) {
            visitor.ctx.emitter.emit_const(-1, Valtype.i32);
            visitor.ctx.emitter.emit_op(Opcodes.i32_xor);
         } else {
            visitor.ctx.emitter.emit_const(-1n, Valtype.i64);
            visitor.ctx.emitter.emit_op(Opcodes.i64_xor);
         }

         visitor.ctx.type_stack.push(type);

         break;
      }

      case '+': {
         visitor.ctx.type_stack.push(type);

         break;
      }

      case 'void': {
         visitor.ctx.emitter.emit_op(Opcodes.drop);
         visitor.ctx.emitter.emit_const(0, Valtype.i32);
         visitor.ctx.type_stack.push(Valtype.i32);

         break;
      }

      default: {
         visitor.ctx.raise(new UnsupportedOperationError(visitor.ctx, node.span, node.operator, type));
         visitor.ctx.type_stack.push(type);

         break;
      }
   }

   return node;
}