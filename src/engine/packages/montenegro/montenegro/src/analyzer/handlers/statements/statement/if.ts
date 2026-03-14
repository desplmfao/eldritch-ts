'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/statements/statement/if.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype, Opcodes } from '@eldritch-engine/type-utils/montenegro/wasm';

import { emit_truthy_check } from '@self/analyzer/utilities';

import { ExpressionNoValueError } from '@self/diagnostics/errors/types';

export function handle_if_statement(
   visitor: IMontenegroVisitor,
   //
   node: swc.IfStatement
): swc.IfStatement {
   visitor.visitExpression(node.test);

   const if_test_type = visitor.ctx.type_stack.pop();

   if (if_test_type == null) {
      visitor.ctx.raise(new ExpressionNoValueError(visitor.ctx, (node.test as swc.CallExpression).span, 'if condition'));
      visitor.ctx.emitter.emit_const(0, Valtype.i32);
   } else {
      emit_truthy_check(visitor, if_test_type);
   }

   visitor.ctx.emitter.emit_op(Opcodes.if, 0x40);
   visitor.ctx.push_control_frame('transparent', false);

   visitor.visitStatement(node.consequent);

   if (node.alternate) {
      visitor.ctx.spill_all();

      visitor.ctx.emitter.emit_op(Opcodes.else);
      visitor.visitStatement(node.alternate);
   }

   visitor.ctx.pop_control_frame();
   visitor.ctx.emitter.emit_op(Opcodes.end);

   return node;
}