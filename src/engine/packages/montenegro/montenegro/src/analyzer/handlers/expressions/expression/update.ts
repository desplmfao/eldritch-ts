'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/expressions/expression/update.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype, Opcodes } from '@eldritch-engine/type-utils/montenegro/wasm';
import type { GlobalSymbol } from '@eldritch-engine/type-utils/montenegro/context';
import type { LocalSymbol } from '@eldritch-engine/type-utils/montenegro/symbols';

import { InvalidAssignmentTargetError, UnsupportedOperationError } from '@self/diagnostics/errors/access';
import { UndefinedSymbolError } from '@self/diagnostics/errors/resolution';

export function handle_update_expression(
   visitor: IMontenegroVisitor,
   //
   node: swc.UpdateExpression,
   //
   hint?: Valtype
): swc.UpdateExpression {
   if (node.argument.type !== 'Identifier') {
      visitor.ctx.raise(new InvalidAssignmentTargetError(visitor.ctx, (node.argument as swc.UpdateExpression).span));
      visitor.ctx.type_stack.push(Valtype.i32);

      return node;
   }

   const name = node.argument.value;

   let local_sym: LocalSymbol | undefined;
   let global_sym: GlobalSymbol | undefined;

   try {
      local_sym = visitor.ctx.resolve_local_symbol(name);
   } catch {
      global_sym = visitor.ctx.resolve_global_symbol(name);
   }

   if (
      !local_sym
      && !global_sym
   ) {
      visitor.ctx.raise(new UndefinedSymbolError(visitor.ctx, node.argument.span, name));
      visitor.ctx.type_stack.push(hint ?? Valtype.i32);

      return node;
   }

   const type = local_sym ? local_sym.wasm_type : global_sym!.wasm_type;
   const idx = local_sym ? local_sym.index : global_sym!.index;

   if (!node.prefix) {
      if (local_sym) {
         visitor.ctx.emitter.emit_op(Opcodes.local_get, idx);
      } else {
         visitor.ctx.emitter.emit_op(Opcodes.global_get, idx);
      }
   }

   if (local_sym) {
      visitor.ctx.emitter.emit_op(Opcodes.local_get, idx);
   } else {
      visitor.ctx.emitter.emit_op(Opcodes.global_get, idx);
   }

   switch (type) {
      case Valtype.i32: {
         visitor.ctx.emitter.emit_const(1, Valtype.i32);
         visitor.ctx.emitter.emit_op(node.operator === '++' ? Opcodes.i32_add : Opcodes.i32_sub);

         break;
      }

      case Valtype.i64: {
         visitor.ctx.emitter.emit_const(1n, Valtype.i64);
         visitor.ctx.emitter.emit_op(node.operator === '++' ? Opcodes.i64_add : Opcodes.i64_sub);

         break;
      }

      case Valtype.f32: {
         visitor.ctx.emitter.emit_const(1, Valtype.f32);
         visitor.ctx.emitter.emit_op(node.operator === '++' ? Opcodes.f32_add : Opcodes.f32_sub);

         break;
      }

      case Valtype.f64: {
         visitor.ctx.emitter.emit_const(1, Valtype.f64);
         visitor.ctx.emitter.emit_op(node.operator === '++' ? Opcodes.f64_add : Opcodes.f64_sub);

         break;
      }

      default: {
         visitor.ctx.raise(new UnsupportedOperationError(visitor.ctx, node.span, 'update expression', type));

         return node;
      }
   }

   if (node.prefix) {
      if (local_sym) {
         visitor.ctx.emitter.emit_op(Opcodes.local_tee, idx);
      } else {
         visitor.ctx.emitter.emit_op(Opcodes.global_set, idx);
         visitor.ctx.emitter.emit_op(Opcodes.global_get, idx);
      }
   } else {
      if (local_sym) {
         visitor.ctx.emitter.emit_op(Opcodes.local_set, idx);
      } else {
         visitor.ctx.emitter.emit_op(Opcodes.global_set, idx);
      }
   }

   visitor.ctx.type_stack.push(type);

   return node;
}