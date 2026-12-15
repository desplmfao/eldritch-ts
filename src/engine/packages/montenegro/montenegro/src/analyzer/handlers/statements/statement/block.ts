import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';

export function handle_block_statement(
   visitor: IMontenegroVisitor,
   //
   node: swc.BlockStatement
): swc.BlockStatement {
   visitor.ctx.push_scope();
   visitor.visitBlockStatement(node);
   visitor.ctx.pop_scope();

   return node;
}