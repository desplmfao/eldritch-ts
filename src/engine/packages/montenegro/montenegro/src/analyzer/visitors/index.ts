'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/visitors/index.ts
 */

import { Visitor } from '@swc/core/Visitor';
import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import type { IMontenegroContext, FunctionSignature } from '@eldritch-engine/type-utils/montenegro/context';
import { Valtype } from '@eldritch-engine/type-utils/montenegro/wasm';

import { handle_expression } from '@self/analyzer/handlers/expressions/index';
import { handle_numeric_literal, handle_boolean_literal, handle_bigint_literal, handle_null_literal } from '@self/analyzer/handlers/literals/index';
import { handle_statement } from '@self/analyzer/handlers/statements/index';
import { handle_declaration } from '@self/analyzer/handlers/declarations/index';

import { resolve_new_expression_ts_type, parse_function_signature, resolve_expression_type, resolve_expression_ts_type, unwrap_type } from '@self/analyzer/handlers/types';
import { discover_class_members } from '@self/analyzer/handlers/classes/discovery';
import { emit_instance_field_initializers } from '@self/analyzer/handlers/classes/utils';
import { handle_class_declaration } from '@self/analyzer/handlers/classes/declaration';
import { handle_constructor } from '@self/analyzer/handlers/classes/constructor';
import { handle_class_method } from '@self/analyzer/handlers/classes/method';
import { handle_module } from '@self/analyzer/handlers/module';

import { get_callee_name } from '@self/analyzer/utilities';

export class MontenegroVisitor extends Visitor implements IMontenegroVisitor {
   readonly ctx: IMontenegroContext;

   z_$active_class_context?: string;
   z_$initializers_emitted: boolean = false;
   z_$is_derived_class: boolean = false;
   z_$super_called: boolean = false;

   constructor(
      ctx: IMontenegroContext
   ) {
      super();

      this.ctx = ctx;
      this.ctx.visitor = this;
   }

   z_$ensure_init_function(): FunctionSignature {
      let sig = this.ctx.function_registry.get(this.ctx.init_function_name!);

      if (!sig) {
         sig = this.ctx.register_local(this.ctx.init_function_name!, [], undefined);
      }

      return sig;
   }

   z_$start_init_block(): void {
      const sig = this.z_$ensure_init_function();

      if (this.ctx.emitter.current_function?.name !== this.ctx.init_function_name) {
         this.ctx.emitter.start_function(
            this.ctx.init_function_name!,
            sig.type_index,
            [],
            undefined,
            false,
            false
         );
      }
   }

   override visitModule(
      module: swc.Module
   ): swc.Module {
      return handle_module(this, module);
   }

   z_$discover_class_members(
      name: string,
      //
      class_decl: swc.ClassDeclaration
   ): void {
      discover_class_members(this, name, class_decl);
   }

   override visitConstructor(
      node: swc.Constructor
   ): swc.Constructor {
      return handle_constructor(this, node);
   }

   override visitClassDeclaration(
      node: swc.ClassDeclaration
   ): swc.ClassDeclaration {
      return handle_class_declaration(this, node);
   }

   override visitClassMethod(
      method: swc.ClassMethod
   ): swc.ClassMethod {
      return handle_class_method(this, method);
   }

   override visitFunctionDeclaration(
      node: swc.FunctionDeclaration
   ): swc.FunctionDeclaration {
      this.ctx.reset_scope();

      return handle_declaration(this, node) as swc.FunctionDeclaration;
   }

   override visitVariableDeclaration(
      node: swc.VariableDeclaration
   ): swc.VariableDeclaration {
      return handle_declaration(this, node) as swc.VariableDeclaration;
   }

   override visitStatement(
      node: swc.Statement
   ): swc.Statement {
      return handle_statement(this, node);
   }

   override visitExpression(
      node: swc.Expression
   ): swc.Expression {
      return handle_expression(this, node);
   }

   visitExpressionHinted(
      node: swc.Expression,
      hint?: Valtype
   ): swc.Expression {
      return handle_expression(this, node, hint);
   }

   override visitCallExpression(
      node: swc.CallExpression
   ): swc.Expression {
      const callee = get_callee_name(node.callee);

      // TODO: unhardcode this
      if (
         this.ctx.is_discovery_pass
         && callee
      ) {
         switch (callee) {
            case '__wasm_memory_def': {
               const min = (node.arguments[0]?.expression as swc.NumericLiteral).value;

               const max = node.arguments[1]?.expression.type === 'NumericLiteral'
                  ? (node.arguments[1].expression as swc.NumericLiteral).value
                  : undefined;

               const shared = node.arguments[2]?.expression.type === 'BooleanLiteral'
                  ? (node.arguments[2].expression as swc.BooleanLiteral).value
                  : false;

               this.ctx.emitter.define_memory(min, max, shared);

               return node;
            }

            case '__wasm_table_def': {
               const min = (node.arguments[0]?.expression as swc.NumericLiteral).value;

               const max = node.arguments[1]?.expression.type === 'NumericLiteral'
                  ? (node.arguments[1].expression as swc.NumericLiteral).value
                  : undefined;

               const type = node.arguments[2]?.expression.type === 'NumericLiteral'
                  ? (node.arguments[2].expression as swc.NumericLiteral).value as Valtype
                  : Valtype.funcref;

               this.ctx.emitter.define_table(min, max, type);

               return node;
            }
         }
      }

      return handle_expression(this, node);
   }

   override visitNumericLiteral(
      node: swc.NumericLiteral
   ): swc.NumericLiteral {
      return handle_numeric_literal(this, node);
   }

   override visitBooleanLiteral(
      node: swc.BooleanLiteral
   ): swc.BooleanLiteral {
      return handle_boolean_literal(this, node);
   }

   override visitBigIntLiteral(
      node: swc.BigIntLiteral
   ): swc.BigIntLiteral {
      return handle_bigint_literal(this, node);
   }

   override visitNullLiteral(
      node: swc.NullLiteral
   ): swc.NullLiteral {
      return handle_null_literal(this, node);
   }

   override visitTsType(
      node: swc.TsType
   ): swc.TsType {
      return node;
   }

   z_$emit_instance_field_initializers(): void {
      emit_instance_field_initializers(this);
   }

   z_$resolve_new_expression_ts_type(
      node: swc.NewExpression
   ): string {
      return resolve_new_expression_ts_type(this, node);
   }

   z_$parse_function_signature(
      ts_signature: string
   ): {
      params: Valtype[],
      return_type?: Valtype;
   } {
      return parse_function_signature(this, ts_signature);
   }

   z_$get_private_name(
      node: swc.PrivateName
   ): string {
      if (node) {
         // @ts-expect-error
         return `#${node.value}`;
      }

      return '';
   }

   z_$resolve_expression_type(
      node: swc.Expression
   ): Valtype {
      return resolve_expression_type(this, node);
   }

   z_$resolve_expression_ts_type(
      node: swc.Expression
   ): string {
      return resolve_expression_ts_type(this, node);
   }

   z_$extract_function(
      item: swc.ModuleItem
   ): swc.FunctionDeclaration | undefined {
      if (item.type === 'FunctionDeclaration') {
         return item;
      }

      if (
         item.type === 'ExportDeclaration'
         && item.declaration.type === 'FunctionDeclaration'
      ) {
         return item.declaration;
      }

      return;
   }

   z_$unwrap_type(
      node: swc.TsType | undefined,
      span?: swc.Span
   ): string {
      return unwrap_type(this, node, span);
   }
}