'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/statements/statement/switch.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Opcodes, Valtype } from '@eldritch-engine/type-utils/montenegro/wasm';

import { emit_widening } from '@self/analyzer/utilities';

import { ExpressionNoValueError } from '@self/diagnostics/errors/types';

export function handle_switch_statement(
   visitor: IMontenegroVisitor,
   //
   node: swc.SwitchStatement
): swc.SwitchStatement {
   visitor.visitExpression(node.discriminant);

   let disc_type = visitor.ctx.type_stack.pop();

   if (disc_type == null) {
      visitor.ctx.raise(new ExpressionNoValueError(visitor.ctx, (node.discriminant as swc.CallExpression).span, 'switch discriminant'));

      disc_type = Valtype.i32;
   }

   const temp_idx = visitor.ctx.local_index_counter++;
   visitor.ctx.emitter.add_local(disc_type);
   visitor.ctx.emitter.emit_op(Opcodes.local_set, temp_idx);
   visitor.ctx.emitter.emit_op(Opcodes.block, 0x40);
   visitor.ctx.push_control_frame('breakable', false);

   const cases = node.cases;
   let default_case: swc.SwitchCase | undefined;

   for (const c of cases) {
      if (!c.test) {
         default_case = c;

         continue;
      }

      visitor.ctx.emitter.emit_op(Opcodes.local_get, temp_idx);

      visitor.visitExpressionHinted(c.test, disc_type);

      const case_type = visitor.ctx.type_stack.pop();

      if (case_type == null) {
         visitor.ctx.raise(new ExpressionNoValueError(visitor.ctx, (c.test as swc.CallExpression).span, 'switch case test'));
      } else if (case_type !== disc_type) {
         emit_widening(visitor, case_type, disc_type, c.test);
      }

      visitor.ctx.emitter.emit_eq(disc_type);
      visitor.ctx.emitter.emit_op(Opcodes.if, 0x40);
      visitor.ctx.push_control_frame('transparent', false);

      for (const stmt of c.consequent) {
         visitor.visitStatement(stmt);
      }

      visitor.ctx.emitter.emit_op(Opcodes.br, 1);
      visitor.ctx.pop_control_frame();
      visitor.ctx.emitter.emit_op(Opcodes.end);
   }

   if (default_case) {
      for (const stmt of default_case.consequent) {
         visitor.visitStatement(stmt);
      }
   }

   visitor.ctx.pop_control_frame();
   visitor.ctx.emitter.emit_op(Opcodes.end);

   return node;
}