'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/expressions/expression/this.ts
 */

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