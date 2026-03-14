'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/builder/visitors/import_visitor.ts
 */

import { Visitor } from '@swc/core/Visitor';
import * as swc from '@swc/core/index';

import type { ImportInfo, ExportAllInfo, LocalExportInfo, ImportSpecifierInfo } from '@eldritch-engine/type-utils/tddi/index';

export class ImportVisitor extends Visitor {
   readonly imports: ImportInfo[] = [];
   readonly export_alls: ExportAllInfo[] = [];
   readonly local_exports: LocalExportInfo[] = [];
   readonly re_exports: ImportInfo[] = [];
   readonly module_paths: Set<string> = new Set();

   z_$memoized_imports_map?: Map<string, ImportInfo>;

   get imports_map(): Map<string, ImportInfo> {
      if (this.z_$memoized_imports_map) {
         return this.z_$memoized_imports_map;
      }

      const map = new Map<string, ImportInfo>();

      const process_info = (import_info: ImportInfo) => {
         if (import_info.default_import) {
            map.set(import_info.default_import.local_name, import_info);
         }

         if (import_info.namespace_import) {
            map.set(import_info.namespace_import.local_name, import_info);
         }

         for (const specifier of import_info.named_imports) {
            map.set(specifier.local_name, import_info);
         }
      };

      for (const import_info of this.imports) {
         process_info(import_info);
      }

      for (const re_export_info of this.re_exports) {
         process_info(re_export_info);
      }

      this.z_$memoized_imports_map = map;
      return this.z_$memoized_imports_map;
   }

   override visitImportDeclaration(
      decl: swc.ImportDeclaration
   ): swc.ImportDeclaration {
      const source_path = decl.source.value;
      this.module_paths.add(source_path);

      const current_import: ImportInfo = {
         source_path: source_path,
         resolved_path: null,
         resolved_source_path: null,
         named_imports: [],
      };

      for (const specifier of decl.specifiers) {
         switch (specifier.type) {
            case 'ImportSpecifier': {
               const s: ImportSpecifierInfo = {
                  original_name: '',
                  local_name: specifier.local.value,
               };

               if (specifier.imported) {
                  s.original_name = specifier.imported.value;
               } else {
                  s.original_name = specifier.local.value;
               }

               current_import.named_imports.push(s);

               break;
            }

            case 'ImportDefaultSpecifier': {
               current_import.default_import = {
                  local_name: specifier.local.value,
               };

               break;
            }

            case 'ImportNamespaceSpecifier': {
               current_import.namespace_import = {
                  local_name: specifier.local.value,
               };

               break;
            }
         }
      }

      this.imports.push(current_import);

      return decl;
   }

   override visitExportNamedDeclaration(
      decl: swc.ExportNamedDeclaration
   ): swc.ExportNamedDeclaration {
      if (decl.source) {
         const source_path = decl.source.value;
         this.module_paths.add(source_path);

         const current_re_export: ImportInfo = {
            source_path: source_path,
            resolved_path: null,
            resolved_source_path: null,
            named_imports: [],
         };

         for (const specifier of decl.specifiers) {
            if (specifier.type === 'ExportSpecifier') {
               const local_name = specifier.exported?.type === 'Identifier'
                  ? specifier.exported.value
                  : specifier.orig.value;

               current_re_export.named_imports.push({
                  original_name: specifier.orig.value,
                  local_name: local_name
               });
            }
         }

         this.re_exports.push(current_re_export);
      }

      return super.visitExportNamedDeclaration(decl) as swc.ExportNamedDeclaration;
   }

   override visitExportDefaultDeclaration(
      decl: swc.ExportDefaultDeclaration
   ): swc.ExportDefaultDeclaration {
      this.local_exports.push({
         name: 'default'
      });

      return super.visitExportDefaultDeclaration(decl) as swc.ExportDefaultDeclaration;
   }

   override visitExportDefaultExpression(
      expr: swc.ExportDefaultExpression
   ): swc.ExportDefaultExpression {
      this.local_exports.push({
         name: 'default'
      });

      return super.visitExportDefaultExpression(expr) as swc.ExportDefaultExpression;
   }

   override visitExportAllDeclaration(
      decl: swc.ExportAllDeclaration
   ): swc.ExportAllDeclaration {
      const source_path = decl.source.value;
      this.module_paths.add(source_path);

      this.export_alls.push({
         source_path: source_path
      });

      return decl;
   }

   override visitCallExpression(
      expr: swc.CallExpression
   ): swc.Expression {
      if (expr.callee.type === 'Import') {
         const arg = expr.arguments[0];
         if (
            arg
            && !arg.spread
            && arg.expression.type === 'StringLiteral'
         ) {
            this.module_paths.add(arg.expression.value);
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

   override visitTsType(
      node: swc.TsType
   ): swc.TsType {
      return node;
   }
}