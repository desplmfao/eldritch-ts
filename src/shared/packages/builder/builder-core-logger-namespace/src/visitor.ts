'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/builder/builder-core-logger-namespace/src/visitor.ts
 */

import { Visitor } from '@swc/core/Visitor';
import type * as swc from '@swc/core/index';

import { format_hash, hash_fnv1a } from '@eldritch-engine/utils/hash';
import type { CodeTransformation } from '@eldritch-engine/utils/std/string';

import { NAMESPACE_PLACEHOLDER } from '@self/constants';

import type { PackageInfo } from '@self/types';

export class NamespaceVisitor extends Visitor {
   readonly transformations: CodeTransformation[] = [];

   current_class_name?: string;
   current_method_name?: string;
   file_span_start: number = 0;

   readonly package_info: PackageInfo;
   readonly relative_path_in_package: string;
   readonly use_readable_namespace: boolean;

   constructor(
      package_info: PackageInfo,
      relative_path_in_package: string,
      use_readable_namespace: boolean
   ) {
      super();

      this.package_info = package_info;
      this.relative_path_in_package = relative_path_in_package;
      this.use_readable_namespace = use_readable_namespace;
   }

   override visitModule(module: swc.Module): swc.Module {
      this.file_span_start = module.span.start;

      return super.visitModule(module) as swc.Module;
   }

   override visitClassDeclaration(decl: swc.ClassDeclaration): swc.ClassDeclaration {
      const old_class_name = this.current_class_name;
      this.current_class_name = decl.identifier.value;

      const result = super.visitClassDeclaration(decl) as swc.ClassDeclaration;

      this.current_class_name = old_class_name;

      return result;
   }

   override visitConstructor(ctor: swc.Constructor): swc.Constructor {
      const old_method_name = this.current_method_name;
      this.current_method_name = 'constructor';

      const result = super.visitConstructor(ctor) as swc.Constructor;

      this.current_method_name = old_method_name;

      return result;
   }

   override visitClassMethod(method: swc.ClassMethod): swc.ClassMethod {
      const old_method_name = this.current_method_name;

      if (method.key.type === 'Identifier') {
         this.current_method_name = method.key.value;
      } else if (method.key.type === 'StringLiteral') {
         this.current_method_name = method.key.value;
      } else {
         this.current_method_name = '[ComputedMethodName]';
      }

      const result = super.visitClassMethod(method) as swc.ClassMethod;

      this.current_method_name = old_method_name;

      return result;
   }

   override visitFunctionDeclaration(decl: swc.FunctionDeclaration): swc.FunctionDeclaration {
      const old_method_name = this.current_method_name;
      const old_class_name = this.current_class_name;

      this.current_method_name = decl.identifier?.value ?? '[AnonymousFunction]';
      this.current_class_name = undefined;

      const result = super.visitFunctionDeclaration(decl) as swc.FunctionDeclaration;

      this.current_method_name = old_method_name;
      this.current_class_name = old_class_name;

      return result;
   }

   override visitCallExpression(expr: swc.CallExpression): swc.Expression {
      if (expr.callee.type !== 'MemberExpression') {
         return super.visitCallExpression(expr) as swc.Expression;
      }

      const method_identifier = expr.callee.property as swc.Identifier;

      if (
         method_identifier?.value === 'get_namespaced_logger'
         && expr.arguments.length >= 1
      ) {
         const first_arg = expr.arguments[0]!;
         const arg_expression = first_arg.expression;

         const class_part = this.current_class_name ? `::${this.current_class_name}` : '';
         const method_part = this.current_method_name ? `::${this.current_method_name}` : '::UnknownContext';

         const readable_base_namespace = `${this.package_info.name}/${this.relative_path_in_package}`;
         const readable_namespace_with_context = `${readable_base_namespace}${class_part}${method_part}`;

         let final_namespace: string;

         if (this.use_readable_namespace) {
            final_namespace = readable_namespace_with_context;
         } else {
            const hash_input_string = readable_namespace_with_context;
            const hash_value = hash_fnv1a(hash_input_string);

            final_namespace = format_hash(hash_value);
         }

         switch (arg_expression.type) {
            case 'StringLiteral': {
               if (arg_expression.value.includes(NAMESPACE_PLACEHOLDER)) {
                  const new_value = arg_expression.value.replace(NAMESPACE_PLACEHOLDER, final_namespace);

                  this.transformations.push({
                     start: arg_expression.span.start - this.file_span_start,
                     end: arg_expression.span.end - this.file_span_start,
                     text: `'${new_value.replace(/'/g, "\\'")}'`,
                  });
               }

               break;
            }

            case 'TemplateLiteral': {
               for (const quasi of arg_expression.quasis) {
                  const placeholder_index = quasi.raw.indexOf(NAMESPACE_PLACEHOLDER);

                  if (placeholder_index !== -1) {
                     const absolute_start = (quasi.span.start - this.file_span_start) + placeholder_index;

                     this.transformations.push({
                        start: absolute_start,
                        end: absolute_start + NAMESPACE_PLACEHOLDER.length,
                        text: final_namespace,
                     });
                  }
               }

               break;
            }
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