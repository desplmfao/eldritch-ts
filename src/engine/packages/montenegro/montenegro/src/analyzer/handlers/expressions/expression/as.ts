'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/expressions/expression/as.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype } from '@eldritch-engine/type-utils/montenegro/wasm';

import { emit_widening } from '@self/analyzer/utilities';

import { ResolutionFailedError } from '@self/diagnostics/errors/resolution';

/** */
export const PASSTHROUGH_CAST_TYPES = new Set([
   'any',
   'unknown'
]);

export function handle_as_expression(
   visitor: IMontenegroVisitor,
   //
   node: swc.TsAsExpression,
   //
   hint?: Valtype
): void {
   const ts_type = visitor.z_$unwrap_type(node.typeAnnotation, node.span);
   const normalized_ts = ts_type.trim().toLowerCase();

   if (PASSTHROUGH_CAST_TYPES.has(normalized_ts)) {
      if (hint != null) {
         visitor.visitExpressionHinted(node.expression, hint);

         return;
      }

      visitor.ctx.resolve_wasm_type(ts_type, node);
      visitor.visitExpression(node.expression);

      return;
   }

   const target_wasm_type = visitor.ctx.resolve_wasm_type(ts_type, node);

   if (target_wasm_type == null) {
      visitor.ctx.raise(new ResolutionFailedError(visitor.ctx, node.typeAnnotation.span, ts_type));

      visitor.visitExpression(node.expression);

      visitor.ctx.type_stack.push(Valtype.i32);

      return;
   }

   if (['NumericLiteral', 'BooleanLiteral', 'BigIntLiteral'].includes(node.expression.type)) {
      visitor.visitExpressionHinted(node.expression, target_wasm_type);
   } else {
      visitor.visitExpressionHinted(node.expression, target_wasm_type);

      const source_type = visitor.ctx.type_stack.pop();

      if (
         source_type != null
         && source_type !== target_wasm_type
      ) {
         emit_widening(visitor, source_type, target_wasm_type, node);
      }

      visitor.ctx.type_stack.push(target_wasm_type);
   }
}