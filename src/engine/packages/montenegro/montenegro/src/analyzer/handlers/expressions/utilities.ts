'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/expressions/utilities.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype } from '@eldritch-engine/type-utils/montenegro/wasm';
import { UnsupportedOperationError } from '@self/diagnostics/errors/access';

export function emit_binary_op(
   visitor: IMontenegroVisitor,
   //
   op: swc.BinaryExpression['operator'] | swc.AssignmentExpression['operator'],
   type: Valtype,
   //
   is_simd: boolean
): void {
   switch (op) {
      case '+':
      case '+=': {
         if (is_simd) {
            visitor.ctx.emitter.emit_vec_add(Valtype.f32);
         } else {
            visitor.ctx.emitter.emit_add(type);
         }

         break;
      }

      case '-':
      case '-=': {
         if (is_simd) {
            visitor.ctx.emitter.emit_vec_sub(Valtype.f32);
         } else {
            visitor.ctx.emitter.emit_sub(type);
         }

         break;
      }

      case '*':
      case '*=': {
         if (is_simd) {
            visitor.ctx.emitter.emit_vec_mul(Valtype.f32);
         } else {
            visitor.ctx.emitter.emit_mul(type);
         }

         break;
      }

      case '/':
      case '/=': {
         if (is_simd) {
            visitor.ctx.emitter.emit_vec_div(Valtype.f32);
         } else {
            visitor.ctx.emitter.emit_div(type);
         }

         break;
      }

      case '%':
      case '%=': {
         visitor.ctx.emitter.emit_rem(type);

         break;
      }

      case '&':
      case '&=': {
         visitor.ctx.emitter.emit_and(type);

         break;
      }

      case '|':
      case '|=': {
         visitor.ctx.emitter.emit_or(type);

         break;
      }

      case '^':
      case '^=': {
         visitor.ctx.emitter.emit_xor(type);

         break;
      }

      case '<<':
      case '<<=': {
         visitor.ctx.emitter.emit_shl(type);

         break;
      }

      case '>>':
      case '>>=': {
         visitor.ctx.emitter.emit_shr_s(type);

         break;
      }

      case '>>>':
      case '>>>=': {
         visitor.ctx.emitter.emit_shr_u(type);

         break;
      }

      default: {
         // TODO: actually get the span instead of a mock
         visitor.ctx.raise(new UnsupportedOperationError(visitor.ctx, { start: 0, end: 0, ctxt: 0 } as swc.Span, op, type));
      }
   }
}