'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/builder/visitors/optimizations/index_accessor_rewriter.ts
 */

import { Visitor } from '@swc/core/Visitor';
import type * as swc from '@swc/core/index';

import type { MetadataClassExtracted } from '@eldritch-engine/type-utils/guerrero/index';
import type { IBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';
import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import type { CodeTransformation } from '@eldritch-engine/utils/std/string';

import { RewriterContext, type Scope } from '@self/builder/visitors/optimizations/index_accessor/types';
import { TypeInferencer } from '@self/builder/visitors/optimizations/index_accessor/type_inferencer';
import { AccessorTransformer } from '@self/builder/visitors/optimizations/index_accessor/transformer';
import { stringify_expression } from '@self/builder/visitors/optimizations/index_accessor/ast_utils';

import { push_scope, pop_scope, process_params } from '@self/builder/visitors/optimizations/index_accessor/handlers/scoping';
import { handle_variable_declarator } from '@self/builder/visitors/optimizations/index_accessor/handlers/variable';
import { handle_for_of_statement_head } from '@self/builder/visitors/optimizations/index_accessor/handlers/loop';
import { handle_assignment_expression, handle_member_expression, handle_update_expression } from '@self/builder/visitors/optimizations/index_accessor/handlers/expression';

export class IndexAccessorRewriter extends Visitor {
   readonly transformations: CodeTransformation[] = [];
   readonly processed_spans = new Set<string>();

   ctx: RewriterContext;
   inferencer: TypeInferencer;
   transformer: AccessorTransformer;

   current_scope: Scope;
   current_class_meta?: MetadataClassExtracted;

   constructor(
      registry: IBuildTimeRegistry,
      resolver: ITypeResolver,
      file_path: string,
      source_code: string,
      code_bytes: Uint8Array,
      strict: boolean = true
   ) {
      super();

      this.ctx = new RewriterContext(
         registry,
         resolver,
         file_path,
         source_code,
         code_bytes,
         strict,
         0
      );

      this.inferencer = new TypeInferencer(this.ctx);
      this.transformer = new AccessorTransformer(this.ctx, this.transformations);

      this.current_scope = {
         variables: new Map()
      };
   }

   stringify_expression(expr: swc.Expression): string {
      return stringify_expression(
         this.ctx,
         //
         expr,
         (e) => this.inferencer.is_guerrero_collection(e, this.current_scope, this.current_class_meta)
      );
   }

   override visitModule(module: swc.Module): swc.Module {
      this.ctx.file_span_start = module.span.start;

      if (!this.ctx.registry.import_maps.has(this.ctx.file_path)) {
         return module;
      }

      return super.visitModule(module);
   }

   override visitBlockStatement(n: swc.BlockStatement): swc.BlockStatement {
      push_scope(this);
      super.visitBlockStatement(n);
      pop_scope(this);

      return n;
   }

   override visitClassDeclaration(n: swc.ClassDeclaration): swc.Declaration {
      const prev_meta = this.current_class_meta;

      this.current_class_meta = this.ctx.registry.get_class_metadata(n.identifier.value, undefined, this.ctx.file_path);

      push_scope(this);
      super.visitClassDeclaration(n);
      pop_scope(this);

      this.current_class_meta = prev_meta;

      return n;
   }

   override visitFunctionDeclaration(n: swc.FunctionDeclaration): swc.Declaration {
      push_scope(this);
      process_params(this, n.params);
      super.visitFunctionDeclaration(n);
      pop_scope(this);

      return n;
   }

   override visitFunctionExpression(n: swc.FunctionExpression): swc.FunctionExpression {
      push_scope(this);
      process_params(this, n.params);
      super.visitFunctionExpression(n);
      pop_scope(this);

      return n;
   }

   override visitArrowFunctionExpression(n: swc.ArrowFunctionExpression): swc.ArrowFunctionExpression {
      push_scope(this);
      process_params(this, n.params);
      super.visitArrowFunctionExpression(n);
      pop_scope(this);

      return n;
   }

   override visitConstructor(n: swc.Constructor): swc.Constructor {
      push_scope(this);
      process_params(this, n.params);
      super.visitConstructor(n);
      pop_scope(this);

      return n;
   }

   override visitClassMethod(n: swc.ClassMethod): swc.ClassMethod {
      push_scope(this);
      process_params(this, n.function.params);
      super.visitClassMethod(n);
      pop_scope(this);

      return n;
   }

   override visitVariableDeclarator(n: swc.VariableDeclarator): swc.VariableDeclarator {
      handle_variable_declarator(this, n);

      return super.visitVariableDeclarator(n);
   }

   override visitForStatement(n: swc.ForStatement): swc.ForStatement {
      push_scope(this);
      super.visitForStatement(n);
      pop_scope(this);

      return n;
   }

   override visitForOfStatement(n: swc.ForOfStatement): swc.ForOfStatement {
      push_scope(this);

      handle_for_of_statement_head(this, n);

      super.visitForOfStatement(n);
      pop_scope(this);

      return n;
   }

   override visitForInStatement(n: swc.ForInStatement): swc.ForInStatement {
      push_scope(this);

      if (n.left.type === 'VariableDeclaration') {
         for (const decl of n.left.declarations) {
            if (decl.id.type === 'Identifier') {
               this.current_scope.variables.set(
                  decl.id.value,
                  {
                     type: 'string',
                     source_path: this.ctx.file_path,
                     is_guerrero_wrapped: false
                  }
               );
            }
         }
      }

      super.visitForInStatement(n);
      pop_scope(this);

      return n;
   }

   override visitSwitchStatement(n: swc.SwitchStatement): swc.SwitchStatement {
      push_scope(this);
      super.visitSwitchStatement(n);
      pop_scope(this);

      return n;
   }

   override visitCatchClause(n: swc.CatchClause): swc.CatchClause {
      if (!n) {
         return n;
      }

      push_scope(this);

      if (
         n.param
         && n.param.type === 'Identifier'
      ) {
         this.current_scope.variables.set(
            n.param.value,
            {
               type: 'any',
               source_path: this.ctx.file_path,
               is_guerrero_wrapped: false
            }
         );
      }

      super.visitCatchClause(n);
      pop_scope(this);

      return n;
   }

   override visitUpdateExpression(n: swc.UpdateExpression): swc.Expression {
      handle_update_expression(this, n);

      return super.visitUpdateExpression(n);
   }

   override visitAssignmentExpression(n: swc.AssignmentExpression): swc.Expression {
      const result = handle_assignment_expression(this, n);

      this.visitExpression(n.left as swc.Expression);
      this.visitExpression(n.right);

      return result;
   }

   override visitMemberExpression(n: swc.MemberExpression): swc.MemberExpression {
      handle_member_expression(this, n);

      return super.visitMemberExpression(n);
   }

   override visitStatement(stmt: swc.Statement): swc.Statement {
      // @ts-expect-error - using keyword support
      if (stmt.type === 'UsingDeclaration') {
         return stmt;
      }

      return super.visitStatement(stmt);
   }

   override visitTsType(node: swc.TsType): swc.TsType {
      return node;
   }
}