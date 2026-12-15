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