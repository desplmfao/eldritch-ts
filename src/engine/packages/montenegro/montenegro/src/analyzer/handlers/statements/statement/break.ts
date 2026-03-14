'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/statements/statement/break.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Opcodes } from '@eldritch-engine/type-utils/montenegro/wasm';

import { IllegalControlFlowError } from '@self/diagnostics/errors/syntax';

export function handle_break_statement(
   visitor: IMontenegroVisitor,
   //
   node: swc.BreakStatement
): swc.BreakStatement {
   const depth = visitor.ctx.resolve_break_depth();

   if (depth === -1) {
      visitor.ctx.raise(new IllegalControlFlowError(visitor.ctx, node.span, 'break'));

      return node;
   }

   visitor.ctx.emitter.emit_op(Opcodes.br, depth);

   return node;
}