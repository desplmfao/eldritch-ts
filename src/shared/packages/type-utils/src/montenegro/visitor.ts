'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/type-utils/src/montenegro/visitor.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroContext } from '@self/montenegro/context';
import type { Valtype } from '@self/montenegro/wasm';

export interface IMontenegroVisitor {
   readonly ctx: IMontenegroContext;

   z_$is_derived_class: boolean;
   z_$super_called: boolean;

   visitExpression(node: swc.Expression): swc.Expression;
   visitExpressionHinted(node: swc.Expression, hint?: Valtype): swc.Expression;
   visitStatement(node: swc.Statement): swc.Statement;
   visitBlockStatement(node: swc.BlockStatement): swc.BlockStatement;
   visitVariableDeclaration(node: swc.VariableDeclaration): swc.VariableDeclaration;
   visitFunctionDeclaration(node: swc.FunctionDeclaration): swc.FunctionDeclaration;
   visitConstructor(node: swc.Constructor): swc.Constructor;
   visitClassDeclaration(node: swc.ClassDeclaration): swc.ClassDeclaration;
   visitClassMethod(node: swc.ClassMethod): swc.ClassMethod;

   z_$resolve_new_expression_ts_type(node: swc.NewExpression): string;
   z_$parse_function_signature(
      ts_signature: string
   ): {
      params: Valtype[],
      return_type?: Valtype;
   };

   z_$initializers_emitted: boolean;

   z_$discover_class_members(name: string, node: swc.ClassDeclaration): void;
   z_$emit_instance_field_initializers(): void;
   z_$get_private_name(node: swc.PrivateName): string;
   z_$resolve_expression_type(node: swc.Expression): Valtype;
   z_$resolve_expression_ts_type(node: swc.Expression): string;
   z_$unwrap_type(node: swc.TsType | undefined, span?: swc.Span): string;
}