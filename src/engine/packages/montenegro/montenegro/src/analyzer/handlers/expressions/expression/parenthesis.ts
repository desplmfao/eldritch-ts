'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/expressions/expression/parenthesis.ts
 */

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