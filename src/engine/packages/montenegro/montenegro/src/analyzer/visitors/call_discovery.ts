'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/visitors/call_discovery.ts
 */

import { Visitor } from '@swc/core/Visitor';
import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';

import { get_callee_name } from '@self/analyzer/utilities';

export class CallDiscoveryVisitor extends Visitor {
   readonly visitor: IMontenegroVisitor;

   constructor(
      visitor: IMontenegroVisitor
   ) {
      super();

      this.visitor = visitor;
   }

   override visitExportDeclaration(n: swc.ExportDeclaration): swc.ExportDeclaration {
      if (n.declaration) {
         this.visitDeclaration(n.declaration);
      }

      return n;
   }

   override visitFunctionDeclaration(n: swc.FunctionDeclaration): swc.FunctionDeclaration {
      if (n.body) {
         this.visitBlockStatement(n.body);
      }

      return n;
   }

   override visitClassMethod(n: swc.ClassMethod): swc.ClassMethod {
      if (n.function.body) {
         this.visitBlockStatement(n.function.body);
      }

      return n;
   }

   override visitConstructor(n: swc.Constructor): swc.Constructor {
      if (n.body) {
         this.visitBlockStatement(n.body);
      }

      return n;
   }

   override visitCallExpression(n: swc.CallExpression): swc.Expression {
      const name = get_callee_name(n.callee);

      if (
         name
         && !this.visitor.ctx.function_registry.has(name)
      ) {
         this.visitor.ctx.try_resolve_external_import(name);
      }

      return super.visitCallExpression(n);
   }

   override visitStatement(stmt: swc.Statement): swc.Statement {
      // @ts-expect-error
      if (stmt.type === 'UsingDeclaration') {
         return stmt;
      }

      return super.visitStatement(stmt);
   }

   override visitTsType(node: swc.TsType): swc.TsType {
      return node;
   }
}