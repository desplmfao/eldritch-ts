'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/bundler.ts
 */

import { default as path } from 'node:path';

import { Visitor } from '@swc/core/Visitor';
import * as swc from '@swc/core/index';

import type { IBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';
import type { ImportInfo } from '@eldritch-engine/type-utils/tddi/index';

import { normalize_path } from '@eldritch-engine/utils/misc';

export class BundlerVisitor extends Visitor {
   registry: IBuildTimeRegistry;

   file_path: string;
   definitions: Map<string, Map<string, string>>;
   global_definitions: Map<string, string>;
   imports: Map<string, ImportInfo>;

   scope_stack: Set<string>[] = [];
   current_class_name?: string;

   constructor(
      registry: IBuildTimeRegistry,
      //
      file_path: string,
      definitions: Map<string, Map<string, string>>,
      global_definitions: Map<string, string>,
      imports: Map<string, ImportInfo>
   ) {
      super();

      this.file_path = file_path;
      this.registry = registry;
      this.definitions = definitions;
      this.global_definitions = global_definitions;
      this.imports = imports;
   }

   get_unique_name(name: string): string | undefined {
      if (name.startsWith('__wasm_')) {
         return name;
      }

      for (let i = this.scope_stack.length - 1; i >= 0; i--) {
         if (this.scope_stack[i]!.has(name)) {
            return;
         }
      }

      const file_defs = this.definitions.get(this.file_path);

      if (file_defs?.has(name)) {
         return file_defs.get(name);
      }

      const import_info = this.imports.get(name);

      if (
         import_info
         && import_info.resolved_source_path
      ) {
         const target_defs = this.definitions.get(import_info.resolved_source_path);

         if (target_defs) {
            const named_import = import_info.named_imports.find(ni => ni.local_name === name);
            const original_name = named_import ? named_import.original_name : name;

            if (target_defs.has(original_name)) {
               return target_defs.get(original_name);
            }
         }
      }

      if (this.global_definitions.has(name)) {
         return this.global_definitions.get(name);
      }

      return;
   }

   override visitFunctionDeclaration(node: swc.FunctionDeclaration): swc.FunctionDeclaration {
      if (this.scope_stack.length === 0) {
         const original_name = node.identifier.value;

         if (node.decorators) {
            for (const dec of node.decorators) {
               if (
                  dec.expression.type === 'CallExpression'
                  && dec.expression.callee.type === 'Identifier'
                  && dec.expression.callee.value === 'WasmExport'
               ) {
                  if (dec.expression.arguments.length === 0) {
                     dec.expression.arguments.push({
                        expression: {
                           type: 'StringLiteral',
                           value: original_name,
                           span: {
                              start: 0,
                              end: 0,
                              ctxt: 0
                           }
                        }
                     });
                  }
               } else if (
                  dec.expression.type === 'Identifier'
                  && dec.expression.value === 'WasmExport'
               ) {
                  dec.expression = {
                     type: 'CallExpression',
                     span: dec.expression.span,
                     callee: dec.expression,
                     arguments: [
                        {
                           expression: {
                              type: 'StringLiteral',
                              value: original_name,
                              span: {
                                 start: 0,
                                 end: 0,
                                 ctxt: 0
                              }
                           }
                        }
                     ],
                     typeArguments: undefined
                  };
               }
            }
         }

         const unique = this.get_unique_name(original_name);

         if (unique) {
            node.identifier.value = unique;
         }
      }

      this.scope_stack.push(new Set());

      for (const param of node.params) {
         if (param.pat.type === 'Identifier') {
            this.scope_stack[this.scope_stack.length - 1]!.add(param.pat.value);
         }
      }

      const res = super.visitFunctionDeclaration(node) as swc.FunctionDeclaration;
      this.scope_stack.pop();

      return res;
   }

   override visitClassDeclaration(node: swc.ClassDeclaration): swc.ClassDeclaration {
      const original_name = node.identifier.value;
      const unique = this.get_unique_name(original_name);

      if (unique) {
         node.identifier.value = unique;
      }

      this.current_class_name = original_name;

      const result = super.visitClassDeclaration(node) as swc.ClassDeclaration;

      this.current_class_name = undefined;

      return result;
   }

   override visitConstructor(node: swc.Constructor): swc.Constructor {
      this.scope_stack.push(new Set());

      for (const param of node.params) {
         if (param.type === 'Parameter') {
            if (param.pat.type === 'Identifier') {
               this.scope_stack[this.scope_stack.length - 1]!.add(param.pat.value);
            }
         } else if (param.type === 'TsParameterProperty') {
            if (param.param.type === 'Identifier') {
               this.scope_stack[this.scope_stack.length - 1]!.add(param.param.value);
            }
         }
      }

      const result = super.visitConstructor(node) as swc.Constructor;
      this.scope_stack.pop();

      return result;
   }

   override visitClassMethod(node: swc.ClassMethod): swc.ClassMethod {
      if (
         this.current_class_name
         && node.key.type === 'Identifier'
         && node.function.decorators
      ) {
         const method_name = node.key.value;

         let export_name: string;

         switch (node.kind) {
            case 'getter': {
               export_name = `${this.current_class_name}_get_${method_name}`;

               break;
            }

            case 'setter': {
               export_name = `${this.current_class_name}_set_${method_name}`;

               break;
            }

            default: {
               export_name = `${this.current_class_name}_${method_name}`;

               break;
            }
         }

         for (const dec of node.function.decorators) {
            if (
               dec.expression.type === 'CallExpression'
               && dec.expression.callee.type === 'Identifier'
               && dec.expression.callee.value === 'WasmExport'
            ) {
               if (dec.expression.arguments.length === 0) {
                  dec.expression.arguments.push({
                     expression: {
                        type: 'StringLiteral',
                        value: export_name,
                        span: {
                           start: 0,
                           end: 0,
                           ctxt: 0
                        }
                     }
                  });
               }
            } else if (
               dec.expression.type === 'Identifier'
               && dec.expression.value === 'WasmExport'
            ) {
               dec.expression = {
                  type: 'CallExpression',
                  span: dec.expression.span,
                  callee: dec.expression,
                  arguments: [
                     {
                        expression: {
                           type: 'StringLiteral',
                           value: export_name,
                           span: {
                              start: 0,
                              end: 0,
                              ctxt: 0
                           }
                        }
                     }
                  ],
                  typeArguments: undefined
               };
            }
         }
      }

      this.scope_stack.push(new Set());

      for (const param of node.function.params) {
         if (param.pat.type === 'Identifier') {
            this.scope_stack[this.scope_stack.length - 1]!.add(param.pat.value);
         }
      }

      const result = super.visitClassMethod(node) as swc.ClassMethod;
      this.scope_stack.pop();

      return result;
   }

   override visitVariableDeclarator(node: swc.VariableDeclarator): swc.VariableDeclarator {
      if (node.id.type === 'Identifier') {
         if (node.init) {
            node.init = this.visitExpression(node.init);
         }

         if (this.scope_stack.length > 0) {
            this.scope_stack[this.scope_stack.length - 1]!.add(node.id.value);
         }

         if (this.scope_stack.length === 0) {
            const unique = this.get_unique_name(node.id.value);

            if (unique) {
               node.id.value = unique;
            }
         }

         return node;
      }

      return super.visitVariableDeclarator(node);
   }

   override visitIdentifier(node: swc.Identifier): swc.Identifier {
      const unique = this.get_unique_name(node.value);

      if (unique) {
         return {
            ...node,
            value: unique
         };
      }

      return node;
   }

   override visitCallExpression(node: swc.CallExpression): swc.Expression {
      if (
         node.callee.type !== 'Super'
         && node.callee.type !== 'Import'
      ) {
         node.callee = this.visitExpression(node.callee) as swc.Expression;
      }

      if (node.arguments) {
         for (let i = 0; i < node.arguments.length; i++) {
            const arg = node.arguments[i]!;

            arg.expression = this.visitExpression(arg.expression);
         }
      }

      return node;
   }

   override visitTsType(node: swc.TsType): swc.TsType {
      if (
         node.type === 'TsTypeReference'
         && node.typeName.type === 'Identifier'
      ) {
         const unique = this.get_unique_name(node.typeName.value);

         if (unique) {
            node.typeName.value = unique;
         }
      }

      return node;
   }

   override visitModuleItems(items: swc.ModuleItem[]): swc.ModuleItem[] {
      const new_items: swc.ModuleItem[] = [];

      for (const item of items) {
         if (item.type === 'ImportDeclaration') {
            continue;
         }

         let processing_item = item;

         if (item.type === 'ExportDeclaration') {
            processing_item = item.declaration;
         }

         if (
            processing_item.type === 'ExportAllDeclaration'
            || processing_item.type === 'ExportNamedDeclaration'
            || processing_item.type === 'ExportDefaultDeclaration'
            || processing_item.type === 'ExportDefaultExpression'
         ) {
            continue;
         }

         switch (processing_item.type) {
            case 'FunctionDeclaration': {
               const visited = this.visitFunctionDeclaration(processing_item);

               new_items.push(visited);

               break;
            }

            case 'VariableDeclaration': {
               const visited = this.visitVariableDeclaration(processing_item);

               new_items.push(visited);

               break;
            }

            case 'ClassDeclaration': {
               const visited = this.visitClassDeclaration(processing_item);

               new_items.push(visited);

               break;
            }

            default: {
               new_items.push(this.visitModuleItem(processing_item));

               break;
            }
         }
      }

      return new_items;
   }

   override visitStatement(stmt: swc.Statement): swc.Statement {
      // @ts-expect-error
      if (stmt.type === 'UsingDeclaration') {
         return stmt;
      }

      return super.visitStatement(stmt);
   }
}

export class Bundler {
   registry: IBuildTimeRegistry;
   project_root: string;

   definitions = new Map<string, Map<string, string>>();
   global_definitions = new Map<string, string>();

   constructor(
      registry: IBuildTimeRegistry,
      //
      project_root: string
   ) {
      this.registry = registry;
      this.project_root = project_root;
   }

   generate_unique_name(file_path: string, name: string): string {
      const rel = path.relative(this.project_root, file_path);
      const sanitized_path = rel.replace(/[^a-zA-Z0-9]/g, '_');

      return `${sanitized_path}__${name}`;
   }

   get_reverse_map(): Map<string, { original_name: string; file_path: string; }> {
      const map = new Map<string, { original_name: string; file_path: string; }>();

      for (const [file_path, defs] of this.definitions) {
         for (const [original, unique] of defs) {
            map.set(
               unique,
               {
                  original_name: original,
                  file_path
               }
            );
         }
      }

      return map;
   }

   bundle(files: string[]): swc.Module {
      this.global_definitions.clear();

      for (const file of files) {
         const norm_file = normalize_path(file);
         const ast = this.registry.asts.get(norm_file);

         if (!ast) {
            continue;
         }

         const file_defs = new Map<string, string>();
         this.definitions.set(norm_file, file_defs);

         for (const item of ast.body) {
            let decl = item;

            if (item.type === 'ExportDeclaration') {
               decl = item.declaration;
            }

            switch (decl.type) {
               case 'FunctionDeclaration': {
                  let unique: string;

                  if (decl.identifier.value.startsWith('__wasm_')) {
                     unique = decl.identifier.value;
                  } else {
                     unique = this.generate_unique_name(norm_file, decl.identifier.value);
                  }

                  file_defs.set(decl.identifier.value, unique);
                  this.global_definitions.set(decl.identifier.value, unique);

                  break;
               }

               case 'VariableDeclaration': {
                  for (const d of decl.declarations) {
                     if (d.id.type === 'Identifier') {
                        const unique = this.generate_unique_name(norm_file, d.id.value);

                        file_defs.set(d.id.value, unique);

                        this.global_definitions.set(d.id.value, unique);
                     }
                  }

                  break;
               }

               case 'ClassDeclaration': {
                  const unique = this.generate_unique_name(norm_file, decl.identifier.value);

                  file_defs.set(decl.identifier.value, unique);

                  this.global_definitions.set(decl.identifier.value, unique);

                  break;
               }

               default: {
                  break;
               }
            }
         }
      }

      const combined_body: swc.ModuleItem[] = [];

      for (const file of files) {
         const norm_file = normalize_path(file);
         const ast = this.registry.asts.get(norm_file);

         if (!ast) {
            continue;
         }

         const cloned_ast = structuredClone(ast);
         const import_map = this.registry.import_maps.get(norm_file) ?? new Map();

         const visitor = new BundlerVisitor(this.registry, norm_file, this.definitions, this.global_definitions, import_map);
         const transformed_items = visitor.visitModuleItems(cloned_ast.body);

         // what?
         const marker: swc.ExpressionStatement = {
            type: 'ExpressionStatement',
            span: {
               start: 0,
               end: 0,
               ctxt: 0
            },
            expression: {
               type: 'StringLiteral',
               span: {
                  start: 0,
                  end: 0,
                  ctxt: 0
               },
               value: `__AOT_FILE__:${norm_file}:${ast.span.start}`,
            }
         };

         combined_body.push(marker);
         combined_body.push(...transformed_items);
      }

      return {
         type: 'Module',
         body: combined_body,
         span: {
            start: 0,
            end: 0,
            ctxt: 0
         },
         interpreter: ''
      };
   }
}