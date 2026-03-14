'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/statements/statement/for.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Opcodes, Valtype } from '@eldritch-engine/type-utils/montenegro/wasm';

import { emit_truthy_check } from '@self/analyzer/utilities';

import { ExpressionNoValueError } from '@self/diagnostics/errors/types';

export function handle_for_statement(
   visitor: IMontenegroVisitor,
   //
   node: swc.ForStatement
): swc.ForStatement {
   visitor.ctx.push_scope();

   if (node.init) {
      if (node.init.type === 'VariableDeclaration') {
         visitor.visitVariableDeclaration(node.init);
      } else {
         visitor.visitExpression(node.init);

         if (visitor.ctx.type_stack.length > 0) {
            visitor.ctx.emitter.emit_op(Opcodes.drop);
            visitor.ctx.type_stack.pop();
         }
      }
   }

   visitor.ctx.spill_all();

   visitor.ctx.emitter.emit_op(Opcodes.block, 0x40);
   visitor.ctx.push_control_frame('breakable', false);

   visitor.ctx.emitter.emit_op(Opcodes.loop, 0x40);
   visitor.ctx.push_control_frame('transparent', true);

   if (node.test) {
      visitor.visitExpression(node.test);

      const test_type = visitor.ctx.type_stack.pop();

      if (test_type == null) {
         visitor.ctx.raise(new ExpressionNoValueError(visitor.ctx, (node.test as swc.CallExpression).span, 'for loop condition'));
         visitor.ctx.emitter.emit_const(1, Valtype.i32);
      } else {
         emit_truthy_check(visitor, test_type);
      }

      visitor.ctx.emitter.emit_op(Opcodes.i32_eqz);
      visitor.ctx.emitter.emit_op(Opcodes.br_if, 1);
   }

   visitor.ctx.emitter.emit_op(Opcodes.block, 0x40);
   visitor.ctx.push_control_frame('continuable', false);

   visitor.visitStatement(node.body);

   visitor.ctx.pop_control_frame();
   visitor.ctx.emitter.emit_op(Opcodes.end);

   if (node.update) {
      visitor.visitExpression(node.update);

      if (visitor.ctx.type_stack.length > 0) {
         visitor.ctx.emitter.emit_op(Opcodes.drop);
         visitor.ctx.type_stack.pop();
      }
   }

   visitor.ctx.emitter.emit_op(Opcodes.br, 0);
   visitor.ctx.pop_control_frame();
   visitor.ctx.emitter.emit_op(Opcodes.end);
   visitor.ctx.pop_control_frame();
   visitor.ctx.emitter.emit_op(Opcodes.end);
   visitor.ctx.pop_scope();

   return node;
}