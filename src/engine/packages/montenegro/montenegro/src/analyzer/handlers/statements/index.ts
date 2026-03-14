'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/statements/index.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';

import { handle_block_statement } from '@self/analyzer/handlers/statements/statement/block';
import { handle_while_statement } from '@self/analyzer/handlers/statements/statement/while';
import { handle_if_statement } from '@self/analyzer/handlers/statements/statement/if';
import { handle_return_statement } from '@self/analyzer/handlers/statements/statement/return';
import { handle_expression_statement } from '@self/analyzer/handlers/statements/statement/expression';
import { handle_for_statement } from '@self/analyzer/handlers/statements/statement/for';
import { handle_break_statement } from '@self/analyzer/handlers/statements/statement/break';
import { handle_continue_statement } from '@self/analyzer/handlers/statements/statement/continue';
import { handle_switch_statement } from '@self/analyzer/handlers/statements/statement/switch';

import { handle_declaration } from '@self/analyzer/handlers/declarations/index';
import { UnsupportedFeatureError } from '@self/diagnostics/errors/syntax';

export function handle_statement(
   visitor: IMontenegroVisitor,
   //
   node: swc.Statement
): swc.Statement {
   visitor.ctx.spill_all();

   switch (node.type) {
      case 'BlockStatement': {
         return handle_block_statement(visitor, node);
      }

      case 'WhileStatement': {
         return handle_while_statement(visitor, node);
      }

      case 'ForStatement': {
         return handle_for_statement(visitor, node);
      }

      case 'IfStatement': {
         return handle_if_statement(visitor, node);
      }

      case 'SwitchStatement': {
         return handle_switch_statement(visitor, node);
      }

      case 'ReturnStatement': {
         return handle_return_statement(visitor, node);
      }

      case 'BreakStatement': {
         return handle_break_statement(visitor, node);
      }

      case 'ContinueStatement': {
         return handle_continue_statement(visitor, node);
      }

      case 'ExpressionStatement': {
         return handle_expression_statement(visitor, node);
      }

      case 'FunctionDeclaration':
      case 'VariableDeclaration':
      case 'ClassDeclaration': {
         return handle_declaration(visitor, node);
      }

      default: {
         visitor.ctx.raise(new UnsupportedFeatureError(visitor.ctx, node.span, `statement type '${node.type}'`));

         break;
      }
   }

   return node;
}