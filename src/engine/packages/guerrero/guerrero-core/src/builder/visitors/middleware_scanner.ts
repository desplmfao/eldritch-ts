'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/builder/visitors/middleware_scanner.ts
 */

import { Visitor } from '@swc/core/Visitor';
import type * as swc from '@swc/core/index';

import type { IBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';
import type { IBuilderMiddleware } from '@eldritch-engine/type-utils/builder/middleware';

import type { ImportInfo } from '@eldritch-engine/type-utils/tddi/index';

export class BuilderMiddlewareScannerVisitor extends Visitor {
   readonly registry: IBuildTimeRegistry;
   readonly middlewares: IBuilderMiddleware[];
   readonly file_path: string;
   readonly imports: Map<string, ImportInfo>;

   constructor(
      registry: IBuildTimeRegistry,
      middlewares: IBuilderMiddleware[],
      file_path: string,
      imports: Map<string, ImportInfo>
   ) {
      super();

      this.registry = registry;
      this.middlewares = middlewares;
      this.file_path = file_path;
      this.imports = imports;
   }

   override visitCallExpression(expr: swc.CallExpression): swc.Expression {
      for (const middleware of this.middlewares) {
         if (middleware.on_analyze_call_expression) {
            middleware.on_analyze_call_expression(
               expr,
               this.registry,
               this.file_path,
               this.imports
            );
         }
      }

      return super.visitCallExpression(expr) as swc.Expression;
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