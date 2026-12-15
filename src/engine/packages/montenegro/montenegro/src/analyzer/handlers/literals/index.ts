import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype } from '@eldritch-engine/type-utils/montenegro/wasm';

export function handle_numeric_literal(
   visitor: IMontenegroVisitor,
   //
   node: swc.NumericLiteral,
   //
   hint?: Valtype
): swc.NumericLiteral {
   let resolved_type = hint;

   if (resolved_type == null) {
      const raw = node.raw
         || String(node.value);

      const is_floating_point = raw.includes('.')
         || raw.includes('e');

      resolved_type = is_floating_point
         ? Valtype.f64
         : Valtype.i32;
   }

   visitor.ctx.emitter.emit_const(node.value, resolved_type);
   visitor.ctx.type_stack.push(resolved_type);

   return node;
}

export function handle_boolean_literal(
   visitor: IMontenegroVisitor,
   //
   node: swc.BooleanLiteral
): swc.BooleanLiteral {
   visitor.ctx.emitter.emit_const(node.value ? 1 : 0, Valtype.i32);
   visitor.ctx.type_stack.push(Valtype.i32);

   return node;
}

export function handle_bigint_literal(
   visitor: IMontenegroVisitor,
   //
   node: swc.BigIntLiteral
): swc.BigIntLiteral {
   const val = BigInt(node.raw?.toString().replace(/n$/, '')!);

   visitor.ctx.emitter.emit_const(val, Valtype.i64);
   visitor.ctx.type_stack.push(Valtype.i64);

   return node;
}

export function handle_null_literal(
   visitor: IMontenegroVisitor,
   //
   node: swc.NullLiteral
): swc.NullLiteral {
   visitor.ctx.emitter.emit_const(0, Valtype.i32);
   visitor.ctx.type_stack.push(Valtype.i32);

   return node;
}