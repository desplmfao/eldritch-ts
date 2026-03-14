'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/declarations/index.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';

import { handle_function_declaration } from '@self/analyzer/handlers/declarations/declaration/function';
import { handle_variable_declaration } from '@self/analyzer/handlers/declarations/declaration/variable';

import { UnsupportedFeatureError } from '@self/diagnostics/errors/syntax';

export function handle_declaration(
   visitor: IMontenegroVisitor,
   //
   node: swc.Declaration
): swc.Declaration {
   switch (node.type) {
      case 'FunctionDeclaration': {
         return handle_function_declaration(visitor, node);
      }

      case 'VariableDeclaration': {
         return handle_variable_declaration(visitor, node);
      }

      case 'ClassDeclaration': {
         return visitor.visitClassDeclaration(node);
      }

      default: {
         visitor.ctx.raise(new UnsupportedFeatureError(visitor.ctx, node.span, `declaration type '${node.type}'`));

         return node;
      }
   }
}