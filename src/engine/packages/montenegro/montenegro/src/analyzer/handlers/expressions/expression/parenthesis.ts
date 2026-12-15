import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import type { Valtype } from '@eldritch-engine/type-utils/montenegro/wasm';

import { handle_expression } from '@self/analyzer/handlers/expressions/index';

export function handle_parenthesis_expression(
   visitor: IMontenegroVisitor,
   //
   node: swc.ParenthesisExpression,
   //
   hint?: Valtype
): swc.Expression {
   return handle_expression(visitor, node.expression, hint);
}