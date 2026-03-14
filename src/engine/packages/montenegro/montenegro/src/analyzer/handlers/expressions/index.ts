'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/expressions/index.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype } from '@eldritch-engine/type-utils/montenegro/wasm';

import { handle_numeric_literal, handle_boolean_literal, handle_bigint_literal, handle_null_literal } from '@self/analyzer/handlers/literals/index';

import { handle_assignment_expression } from '@self/analyzer/handlers/expressions/expression/assignment';
import { handle_binary_expression } from '@self/analyzer/handlers/expressions/expression/binary';
import { handle_call_expression } from '@self/analyzer/handlers/expressions/expression/call';
import { handle_conditional_expression } from '@self/analyzer/handlers/expressions/expression/conditional';
import { handle_logical_expression } from '@self/analyzer/handlers/expressions/expression/logical';
import { handle_unary_expression } from '@self/analyzer/handlers/expressions/expression/unary';
import { handle_update_expression } from '@self/analyzer/handlers/expressions/expression/update';
import { handle_identifier_expression } from '@self/analyzer/handlers/expressions/expression/identifier';
import { handle_parenthesis_expression } from '@self/analyzer/handlers/expressions/expression/parenthesis';
import { handle_as_expression } from '@self/analyzer/handlers/expressions/expression/as';
import { handle_member_expression } from '@self/analyzer/handlers/expressions/expression/member';
import { handle_this_expression } from '@self/analyzer/handlers/expressions/expression/this';
import { handle_new_expression } from '@self/analyzer/handlers/expressions/expression/new';
import { handle_optional_chaining_expression } from '@self/analyzer/handlers/expressions/expression/optional_chaining';
import { handle_instanceof_expression } from '@self/analyzer/handlers/expressions/expression/instanceof';

import { UnsupportedFeatureError } from '@self/diagnostics/errors/syntax';

export function handle_expression(
   visitor: IMontenegroVisitor,
   //
   node: swc.Expression,
   //
   hint?: Valtype
): swc.Expression {
   switch (node.type) {
      case 'ParenthesisExpression': {
         return handle_parenthesis_expression(visitor, node, hint);
      }

      case 'TsAsExpression': {
         handle_as_expression(visitor, node, hint);

         break;
      }

      case 'NumericLiteral': {
         return handle_numeric_literal(visitor, node, hint);
      }

      case 'BooleanLiteral': {
         return handle_boolean_literal(visitor, node);
      }

      case 'BigIntLiteral': {
         return handle_bigint_literal(visitor, node);
      }

      case 'NullLiteral': {
         return handle_null_literal(visitor, node);
      }

      case 'UnaryExpression': {
         return handle_unary_expression(visitor, node, hint);
      }

      case 'UpdateExpression': {
         return handle_update_expression(visitor, node, hint);
      }

      case 'CallExpression': {
         handle_call_expression(visitor, node, false);

         break;
      }

      case 'NewExpression': {
         handle_new_expression(visitor, node);

         break;
      }

      case 'ConditionalExpression': {
         handle_conditional_expression(visitor, node);

         break;
      }

      case 'Identifier': {
         handle_identifier_expression(visitor, node, hint);

         break;
      }

      case 'AssignmentExpression': {
         handle_assignment_expression(visitor, node);

         break;
      }

      case 'BinaryExpression': {
         if (['&&', '||', '??'].includes(node.operator)) {
            handle_logical_expression(visitor, node);
         } else if (node.operator === 'instanceof') {
            handle_instanceof_expression(visitor, node);
         } else {
            handle_binary_expression(visitor, node, hint);
         }

         break;
      }

      case 'MemberExpression': {
         handle_member_expression(visitor, node);

         break;
      }

      case 'OptionalChainingExpression': {
         handle_optional_chaining_expression(visitor, node);

         break;
      }

      case 'ThisExpression': {
         handle_this_expression(visitor, node);

         break;
      }

      default: {
         // @ts-expect-error - span
         visitor.ctx.raise(new UnsupportedFeatureError(visitor.ctx, node.span, `expression type '${node.type}'`));
         visitor.ctx.type_stack.push(Valtype.i32);

         break;
      }
   }

   return node;
}