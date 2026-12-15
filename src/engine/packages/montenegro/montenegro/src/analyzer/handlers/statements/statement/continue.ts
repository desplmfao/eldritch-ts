import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Opcodes } from '@eldritch-engine/type-utils/montenegro/wasm';

import { IllegalControlFlowError } from '@self/diagnostics/errors/syntax';

export function handle_continue_statement(
   visitor: IMontenegroVisitor,
   //
   node: swc.ContinueStatement
): swc.ContinueStatement {
   const depth = visitor.ctx.resolve_continue_depth();

   if (depth === -1) {
      visitor.ctx.raise(new IllegalControlFlowError(visitor.ctx, node.span, 'continue'));

      return node;
   }

   visitor.ctx.emitter.emit_op(Opcodes.br, depth);

   return node;
}