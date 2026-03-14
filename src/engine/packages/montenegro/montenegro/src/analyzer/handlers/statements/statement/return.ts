'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/statements/statement/return.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Opcodes, Valtype } from '@eldritch-engine/type-utils/montenegro/wasm';

import { handle_call_expression } from '@self/analyzer/handlers/expressions/expression/call';

import { get_callee_name, emit_widening } from '@self/analyzer/utilities';

import { InternalCompilerError } from '@self/diagnostics/errors/internal';
import { TypeMismatchError } from '@self/diagnostics/errors/types';

export function handle_return_statement(
   visitor: IMontenegroVisitor,
   //
   node: swc.ReturnStatement
): swc.ReturnStatement {
   const current_func = visitor.ctx.emitter.current_function;

   if (!current_func) {
      visitor.ctx.raise(new InternalCompilerError(visitor.ctx, node.span, 'return statement outside of function'));

      return node;
   }

   const expected_ret_type = current_func.return_type;

   if (node.argument) {
      let is_tail_call_handled = false;

      if (node.argument.type === 'CallExpression') {
         const callee = node.argument.callee;
         let resolved_name: string | undefined;

         switch (callee.type) {
            case 'Identifier': {
               const name = callee.value;

               let is_local = false;

               try {
                  visitor.ctx.resolve_local_symbol(name);

                  is_local = true;
               } catch { }

               if (!is_local) {
                  resolved_name = name;
               }

               break;
            }

            case 'MemberExpression': {
               const prop = callee.property;

               if (prop.type === 'Identifier') {
                  const obj_type_name = visitor.z_$resolve_expression_ts_type(callee.object);

                  resolved_name = `${obj_type_name}_${prop.value}`;
               }

               break;
            }
         }

         if (
            resolved_name
            && !resolved_name.startsWith('__wasm_')
         ) {
            const callee_sig = visitor.ctx.function_registry.get(resolved_name);

            if (
               callee_sig
               && callee_sig.return_type === expected_ret_type
            ) {
               is_tail_call_handled = handle_call_expression(visitor, node.argument, true);
            }
         }
      }

      if (!is_tail_call_handled) {
         visitor.visitExpressionHinted(node.argument, expected_ret_type);

         const actual_ret_type = visitor.ctx.type_stack.pop();

         if (
            actual_ret_type != null
            && expected_ret_type != null
            && actual_ret_type !== expected_ret_type
         ) {
            emit_widening(visitor, actual_ret_type, expected_ret_type, node.argument);
         }

         visitor.ctx.emitter.emit_op(Opcodes.return);
      }
   } else {
      if (expected_ret_type != null) {
         visitor.ctx.raise(new TypeMismatchError(visitor.ctx, node.span, expected_ret_type, 'void'));
      }

      visitor.ctx.emitter.emit_op(Opcodes.return);
   }

   return node;
}