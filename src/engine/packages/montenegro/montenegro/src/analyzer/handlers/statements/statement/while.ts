import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Opcodes, Valtype } from '@eldritch-engine/type-utils/montenegro/wasm';

import { emit_truthy_check } from '@self/analyzer/utilities';

import { ExpressionNoValueError } from '@self/diagnostics/errors/types';

export function handle_while_statement(
   visitor: IMontenegroVisitor,
   //
   node: swc.WhileStatement
): swc.WhileStatement {
   visitor.ctx.emitter.emit_op(Opcodes.block, 0x40);
   visitor.ctx.push_control_frame('breakable', false);
   visitor.ctx.emitter.emit_op(Opcodes.loop, 0x40);
   visitor.ctx.push_control_frame('continuable', true);

   visitor.visitExpression(node.test);

   const test_type = visitor.ctx.type_stack.pop();

   if (test_type == null) {
      visitor.ctx.raise(new ExpressionNoValueError(visitor.ctx, (node.test as swc.CallExpression).span, 'while condition'));
      visitor.ctx.emitter.emit_const(0, Valtype.i32);
   } else {
      emit_truthy_check(visitor, test_type);
   }

   visitor.ctx.emitter.emit_op(Opcodes.i32_eqz);
   visitor.ctx.emitter.emit_op(Opcodes.br_if, 1);

   visitor.visitStatement(node.body);

   visitor.ctx.spill_all();

   visitor.ctx.emitter.emit_op(Opcodes.br, 0);
   visitor.ctx.pop_control_frame(); // continuable
   visitor.ctx.emitter.emit_op(Opcodes.end);
   visitor.ctx.pop_control_frame(); // breakable
   visitor.ctx.emitter.emit_op(Opcodes.end);

   return node;
}