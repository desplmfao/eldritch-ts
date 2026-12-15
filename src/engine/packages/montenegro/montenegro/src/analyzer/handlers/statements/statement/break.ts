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