'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/statements/statement/expression.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Opcodes } from '@eldritch-engine/type-utils/montenegro/wasm';

export function handle_expression_statement(
   visitor: IMontenegroVisitor,
   //
   node: swc.ExpressionStatement
): swc.ExpressionStatement {
   visitor.visitExpression(node.expression);

   if (visitor.ctx.type_stack.length > 0) {
      visitor.ctx.emitter.emit_op(Opcodes.drop);
      visitor.ctx.type_stack.pop();
   }

   return node;
}