'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/builder/builder-core-logger-filter/src/visitor.ts
 */

import { default as path } from 'node:path';

import { Visitor } from '@swc/core/Visitor';
import type * as swc from '@swc/core/index';

import type { PackageInfo } from '@eldritch-engine/builder-core-logger-namespace/types';
import type { CodeTransformation } from '@eldritch-engine/utils/std/string';

import { LOG_LEVEL_MAP, PLUGIN_NAME } from '@self/constants';
import type { LogFilterSettings } from '@self/types';

export interface LoggerDeclaration {
   name: string;
   span: {
      start: number;
      end: number;
   };
   is_kept: boolean;
}

export class LogFilterVisitor extends Visitor {
   readonly filter_settings: LogFilterSettings;
   readonly package_info: PackageInfo | undefined;
   readonly absolute_file_path: string;
   readonly project_root_path: string;
   readonly verbose: boolean;
   readonly source_code: string;

   transformations: CodeTransformation[] = [];
   logger_declarations = new Map<string, LoggerDeclaration>();

   ast_start_span: number = 0;

   constructor(
      filter_settings: LogFilterSettings,
      package_info: PackageInfo | undefined,
      absolute_file_path: string,
      project_root_path: string,
      source_code: string,
      verbose: boolean
   ) {
      super();

      this.filter_settings = filter_settings;
      this.package_info = package_info;
      this.absolute_file_path = absolute_file_path;
      this.project_root_path = project_root_path;
      this.source_code = source_code;
      this.verbose = verbose;
   }

   get_line_from_offset(offset: number): number {
      if (offset < 0) {
         return 1;
      }

      const relative_offset = offset - this.ast_start_span;
      const valid_offset = Math.min(relative_offset, this.source_code.length);

      let line_number = 1;

      for (let i = 0; i < valid_offset; i++) {
         if (this.source_code[i] === '\n') {
            line_number++;
         }
      }

      return line_number;
   }

   get_base_namespace_for_file(): string {
      if (this.package_info) {
         const relative_path = path.relative(this.package_info.root_path, this.absolute_file_path)
            .split(path.sep).join('/')
            .replace(/\.[jt]sx?$/, '');

         return `${this.package_info.name}/${relative_path}`;
      }

      return path.relative(this.project_root_path, this.absolute_file_path)
         .split(path.sep).join('/')
         .replace(/\.[jt]sx?$/, '');
   }

   override visitModule(module: swc.Module): swc.Module {
      this.ast_start_span = module.span.start;

      super.visitModule(module);

      return module;
   }

   override visitVariableDeclaration(decl: swc.VariableDeclaration): swc.VariableDeclaration {
      for (const d of decl.declarations) {
         if (
            d.id.type === 'Identifier'
            && d.init?.type === 'CallExpression'
            && d.init.callee.type === 'MemberExpression'
            && d.init.callee.property.type === 'Identifier'
            && d.init.callee.property.value === 'get_namespaced_logger'
         ) {
            const span_to_remove = (decl.declarations.length === 1) ? decl.span : d.span;

            this.logger_declarations.set(
               d.id.value,
               {
                  name: d.id.value,
                  span: span_to_remove,
                  is_kept: false
               }
            );
         }
      }

      return super.visitVariableDeclaration(decl);
   }

   override visitVariableDeclarator(d: swc.VariableDeclarator): swc.VariableDeclarator {
      if (
         d.id.type === 'Identifier'
         && this.logger_declarations.has(d.id.value)
      ) {
         if (d.init) {
            d.init = this.visitExpression(d.init);
         }

         return d;
      }

      return super.visitVariableDeclarator(d);
   }

   override visitIdentifier(id: swc.Identifier): swc.Identifier {
      const decl = this.logger_declarations.get(id.value);

      if (decl) {
         decl.is_kept = true;
      }

      return id;
   }

   override visitCallExpression(expr: swc.CallExpression): swc.Expression {
      if (expr.callee.type === 'MemberExpression') {
         let log_method_name: string | undefined;

         const member_expr = expr.callee;

         if (member_expr.property.type === 'Identifier') {
            log_method_name = member_expr.property.value;
         }

         if (
            log_method_name
            && LOG_LEVEL_MAP.has(log_method_name)
         ) {
            const call_log_level_numeric = LOG_LEVEL_MAP.get(log_method_name)!;

            let namespace_for_call: string | undefined;
            let logger_var_name: string | undefined;

            if (member_expr.object.type === 'Identifier') {
               logger_var_name = member_expr.object.value;

               if (this.logger_declarations.has(logger_var_name)) {
                  namespace_for_call = this.get_base_namespace_for_file();
               }
            } else if (
               member_expr.object.type === 'CallExpression'
               && member_expr.object.callee.type === 'MemberExpression'
               && member_expr.object.callee.property.type === 'Identifier'
               && member_expr.object.callee.property.value === 'get_namespaced_logger'
               && member_expr.object.arguments.length > 0
               && member_expr.object.arguments[0]?.expression.type === 'StringLiteral'
            ) {
               namespace_for_call = member_expr.object.arguments[0].expression.value;
            } else if (
               expr.arguments.length > 0
               && expr.arguments[0]?.expression.type === 'StringLiteral'
            ) {
               const first_arg_val = expr.arguments[0].expression.value;
               if (
                  first_arg_val.includes('::')
                  || first_arg_val.includes('/')
                  || first_arg_val.startsWith('@')
               ) {
                  namespace_for_call = first_arg_val;
               }
            }

            if (namespace_for_call == null) {
               namespace_for_call = this.get_base_namespace_for_file();
            }

            if (namespace_for_call != null) {
               let effective_filter_level = this.filter_settings.default_level_numeric;
               let matched_rule_info = `default (${this.filter_settings.default_level_numeric})`;

               for (const rule of this.filter_settings.rules) {
                  if (rule.pattern.test(namespace_for_call)) {
                     effective_filter_level = rule.level;
                     matched_rule_info = `rule '${rule.original_pattern}=${rule.original_level_string}' (level ${rule.level})`;

                     break;
                  }
               }

               if (this.verbose) {
                  const line_num = this.get_line_from_offset(expr.span.start);
                  const file_loc = path.relative(this.project_root_path, this.absolute_file_path);

                  console.debug(`[${PLUGIN_NAME}] ${file_loc}:${line_num}: log call ${log_method_name} (level ${call_log_level_numeric}) in namespace '${namespace_for_call}'. matched: ${matched_rule_info}. effective: ${effective_filter_level}.`);
               }

               if (call_log_level_numeric < effective_filter_level) {
                  if (this.verbose) {
                     const line_num = this.get_line_from_offset(expr.span.start);
                     const file_loc = path.relative(this.project_root_path, this.absolute_file_path);

                     console.debug(`[${PLUGIN_NAME}] ${file_loc}:${line_num}: -> removing log call`);
                  }

                  const start = expr.span.start - this.ast_start_span;
                  const end = expr.span.end - this.ast_start_span;

                  let real_end = end;
                  let lookahead_idx = real_end;

                  while (lookahead_idx < this.source_code.length) {
                     const char = this.source_code[lookahead_idx];

                     if (
                        char === ' '
                        || char === '\t'
                     ) {
                        lookahead_idx++;

                        continue;
                     }

                     if (char === ';') {
                        real_end = lookahead_idx + 1;
                     }

                     break;
                  }

                  const length = real_end - start;

                  this.transformations.push({
                     start,
                     end: real_end,
                     text: ' '.repeat(length),
                     anchor: logger_var_name
                  });

                  return expr;
               }
            }
         }
      }

      return super.visitCallExpression(expr);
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