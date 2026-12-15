import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype, Opcodes } from '@eldritch-engine/type-utils/montenegro/wasm';

import { SuperNotCalledError } from '@self/diagnostics/errors/syntax';

export function handle_this_expression(
   visitor: IMontenegroVisitor,
   //
   node: swc.ThisExpression
): void {
   if (
      visitor.ctx.active_member_context === 'constructor'
      && visitor.z_$is_derived_class
      && !visitor.z_$super_called
   ) {
      visitor.ctx.raise(new SuperNotCalledError(visitor.ctx, node.span));
   }

   visitor.ctx.emitter.emit_op(Opcodes.local_get, 0);
   visitor.ctx.type_stack.push(Valtype.i32);
}