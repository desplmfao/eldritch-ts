'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/builder/visitors/validation/array_abstract_emplace.ts
 */

import { Visitor } from '@swc/core/Visitor';
import type * as swc from '@swc/core/index';

import type { IBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';
import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';
import type { MetadataClassExtracted } from '@eldritch-engine/type-utils/guerrero/index';

import { type_node_to_string } from '@self/visitors/utils/ast_helpers';

export interface Scope {
   variables: Map<string, string>;
   type_parameters: Map<string, string>;
   parent?: Scope;
}

export class ArrayAbstractEmplaceValidator extends Visitor {
   readonly registry: IBuildTimeRegistry;
   readonly resolver: ITypeResolver;
   readonly file_path: string;
   readonly file_code: string;

   file_span_start: number = 0;
   current_class_meta?: MetadataClassExtracted;
   current_scope: Scope;

   constructor(
      registry: IBuildTimeRegistry,
      resolver: ITypeResolver,
      file_path: string,
      file_code: string
   ) {
      super();

      this.registry = registry;
      this.resolver = resolver;
      this.file_path = file_path;
      this.file_code = file_code;

      this.current_scope = {
         variables: new Map(),
         type_parameters: new Map()
      };
   }

   override visitModule(module: swc.Module): swc.Module {
      this.file_span_start = module.span.start;

      return super.visitModule(module);
   }

   z_$push_scope(type_params?: swc.TsTypeParameterDeclaration) {
      const new_scope: Scope = {
         variables: new Map(),
         type_parameters: new Map(),
         parent: this.current_scope
      };

      if (type_params) {
         for (const param of type_params.parameters) {
            if (param.constraint) {
               const constraint_str = type_node_to_string(this.file_code, this.file_span_start, param.constraint);

               new_scope.type_parameters.set(param.name.value, constraint_str);
            }
         }
      }

      this.current_scope = new_scope;
   }

   z_$pop_scope() {
      if (this.current_scope.parent) {
         this.current_scope = this.current_scope.parent;
      }
   }

   override visitBlockStatement(block: swc.BlockStatement): swc.BlockStatement {
      this.z_$push_scope();
      super.visitBlockStatement(block);
      this.z_$pop_scope();

      return block;
   }

   override visitClassDeclaration(decl: swc.ClassDeclaration): swc.Declaration {
      this.z_$push_scope(decl.typeParams);

      const prev_meta = this.current_class_meta;
      this.current_class_meta = this.registry.get_class_metadata(decl.identifier.value, undefined, this.file_path);

      super.visitClassDeclaration(decl);

      this.current_class_meta = prev_meta;
      this.z_$pop_scope();

      return decl;
   }

   z_$process_params(params: swc.Param[]) {
      for (const param of params) {
         if (param.pat.type === 'Identifier') {
            const id = param.pat;

            // @ts-expect-error
            const type_ann = id.typeAnnotation?.typeAnnotation;

            if (type_ann) {
               const type_str = type_node_to_string(this.file_code, this.file_span_start, type_ann);

               this.current_scope.variables.set(id.value, type_str);
            }
         }
      }
   }

   override visitFunctionDeclaration(decl: swc.FunctionDeclaration): swc.Declaration {
      this.z_$push_scope(decl.typeParameters);
      this.z_$process_params(decl.params);
      super.visitFunctionDeclaration(decl);
      this.z_$pop_scope();

      return decl;
   }

   override visitFunctionExpression(expr: swc.FunctionExpression): swc.FunctionExpression {
      this.z_$push_scope(expr.typeParameters);
      this.z_$process_params(expr.params);
      super.visitFunctionExpression(expr);
      this.z_$pop_scope();

      return expr;
   }

   override visitArrowFunctionExpression(expr: swc.ArrowFunctionExpression): swc.Expression {
      this.z_$push_scope(expr.typeParameters);

      for (const pat of expr.params) {
         if (pat.type === 'Identifier') {
            // @ts-expect-error
            const type_ann = pat.typeAnnotation?.typeAnnotation;

            if (type_ann) {
               const type_str = type_node_to_string(this.file_code, this.file_span_start, type_ann);

               this.current_scope.variables.set(pat.value, type_str);
            }
         }
      }

      super.visitArrowFunctionExpression(expr);

      this.z_$pop_scope();

      return expr;
   }

   override visitConstructor(n: swc.Constructor): swc.Constructor {
      this.z_$push_scope();

      for (const param of n.params) {
         if (param.type === 'Parameter') {
            if (param.pat.type === 'Identifier') {
               const id = param.pat;

               // @ts-expect-error
               const type_ann = id.typeAnnotation?.typeAnnotation;

               if (type_ann) {
                  const type_str = type_node_to_string(this.file_code, this.file_span_start, type_ann);

                  this.current_scope.variables.set(id.value, type_str);
               }
            }
         } else if (param.type === 'TsParameterProperty') {
            if (param.param.type === 'Identifier') {
               const id = param.param;
               const type_ann = id.typeAnnotation?.typeAnnotation;

               if (type_ann) {
                  const type_str = type_node_to_string(this.file_code, this.file_span_start, type_ann);

                  this.current_scope.variables.set(id.value, type_str);
               }
            }
         }
      }

      super.visitConstructor(n);
      this.z_$pop_scope();

      return n;
   }

   override visitClassMethod(method: swc.ClassMethod): swc.ClassMethod {
      this.z_$push_scope(method.function.typeParameters);
      this.z_$process_params(method.function.params);
      super.visitClassMethod(method);
      this.z_$pop_scope();

      return method;
   }

   override visitVariableDeclarator(decl: swc.VariableDeclarator): swc.VariableDeclarator {
      if (decl.id.type === 'Identifier') {
         const var_name = decl.id.value;
         let type_string: string | undefined;

         // @ts-expect-error
         if (decl.id.typeAnnotation) {
            // @ts-expect-error
            type_string = type_node_to_string(this.file_code, this.file_span_start, decl.id.typeAnnotation.typeAnnotation);
         } else if (decl.init) {
            type_string = this.z_$infer_type_from_expression(decl.init);
         }

         if (type_string) {
            this.current_scope.variables.set(var_name, type_string);
         }
      }

      return super.visitVariableDeclarator(decl);
   }

   override visitAssignmentExpression(n: swc.AssignmentExpression): swc.Expression {
      if (
         n.left.type === 'MemberExpression'
         && n.left.property.type === 'Computed'
      ) {
         const type_string = this.z_$infer_type_from_expression(n.left.object);

         if (type_string) {
            this.z_$validate_access(type_string, n.span, 2);
         }
      }

      return super.visitAssignmentExpression(n);
   }

   override visitCallExpression(expr: swc.CallExpression): swc.Expression {
      if (
         expr.callee.type === 'MemberExpression'
         && expr.callee.property.type === 'Identifier'
         && expr.callee.property.value === 'emplace'
      ) {
         const obj_expr = expr.callee.object;
         const type_string = this.z_$infer_type_from_expression(obj_expr);

         if (type_string) {
            this.z_$validate_access(type_string, expr.span, expr.arguments.length);
         }
      }

      return super.visitCallExpression(expr);
   }

   z_$validate_access(
      type_string: string,
      span: swc.Span,
      arg_count: number
   ): void {
      try {
         const resolved = this.resolver.resolve(type_string, false, undefined, this.file_path);
         const binary_info = resolved.binary_type_info;

         if (!binary_info) {
            return;
         }

         let element_type = binary_info.element_type;

         if (!element_type) {
            return;
         }

         if (this.z_$is_generic(element_type)) {
            element_type = this.z_$get_constraint(element_type) ?? element_type;
         }

         const resolved_element = this.resolver.resolve(
            element_type,
            false,
            undefined,
            this.file_path
         );

         // console.info(resolved_element.type_node.kind === 'identifier' ? `${resolved_element.type_node.name}, ${resolved_element.type_node.path}` : undefined);

         if (resolved_element.binary_type_info.is_abstract_type) {
            if (arg_count < 2) {
               // TODO: anchor support
               const offset = span.start - this.file_span_start;
               const lines = this.file_code.substring(0, offset).split('\n');
               const line_num = lines.length;
               const col_num = lines[lines.length - 1]!.length + 1;

               throw new Error(
                  `validation error:\n`
                  + `   file: ${this.file_path}:${line_num}:${col_num}\n`
                  + `   type: '${type_string}' (array of abstract '${element_type}')\n`
                  + `   reason: abstract arrays require a constructor hint when assigning or emplacing\n`
                  + `   fix: use 'arr.emplace(index, ConcreteType)' or 'arr[index] = ConcreteType' instead of empty access`
               );
            }
         }
      } catch (e) {
         if ((e as Error).message.includes('validation error')) {
            throw e;
         }
      }
   }

   z_$infer_type_from_expression(expr: swc.Expression): string | undefined {
      if (
         expr.type === 'MemberExpression'
         && expr.object.type === 'ThisExpression'
         && expr.property.type === 'Identifier'
         && this.current_class_meta
      ) {
         const prop_name = expr.property.value;
         const prop_meta = this.current_class_meta.properties.find((p) => p.property_key === prop_name);

         if (prop_meta) {
            return prop_meta.type;
         }
      }

      if (expr.type === 'Identifier') {
         let scope: Scope | undefined = this.current_scope;

         while (scope) {
            if (scope.variables.has(expr.value)) {
               return scope.variables.get(expr.value);
            }

            scope = scope.parent;
         }
      }

      if (expr.type === 'MemberExpression') {
         const parent_type = this.z_$infer_type_from_expression(expr.object);

         if (!parent_type) {
            return;
         }

         try {
            const resolved_parent = this.resolver.resolve(
               parent_type,
               false,
               undefined,
               this.file_path
            );

            if (expr.property.type === 'Computed') {
               const bin_info = resolved_parent.binary_type_info;

               if (bin_info.element_type) {
                  return bin_info.element_type;
               }

               // TODO: handle tuple access
               return;
            }

            if (expr.property.type === 'Identifier') {
               const prop_name = expr.property.value;
               const parent_meta_candidates: MetadataClassExtracted[] = [];

               if (resolved_parent.schema_layout) {
                  const meta = this.registry.get_class_metadata(
                     resolved_parent.canonical_string,
                     resolved_parent.source_path,
                     this.file_path
                  );

                  if (meta) {
                     parent_meta_candidates.push(meta);
                  }
               }

               if (
                  resolved_parent.binary_type_info.is_union
                  && resolved_parent.binary_type_info.variants
               ) {
                  for (const variant of resolved_parent.binary_type_info.variants) {
                     try {
                        const variant_resolved = this.resolver.resolve(variant.type_string, false, undefined, this.file_path);

                        if (variant_resolved.schema_layout) {
                           const meta = this.registry.get_class_metadata(
                              variant_resolved.canonical_string,
                              variant_resolved.source_path,
                              this.file_path
                           );

                           if (meta) {
                              parent_meta_candidates.push(meta);
                           }
                        }
                     } catch { }
                  }
               }

               for (const meta of parent_meta_candidates) {
                  const prop = meta.properties.find(p => String(p.property_key) === prop_name);

                  if (prop) {
                     return prop.type;
                  }
               }
            }
         } catch (e) {
            // not a guerrero struct
         }
      }

      return;
   }

   z_$is_generic(name: string): boolean {
      let scope: Scope | undefined = this.current_scope;

      while (scope) {
         if (scope.type_parameters.has(name)) {
            return true;
         }

         scope = scope.parent;
      }

      return false;
   }

   z_$get_constraint(name: string): string | undefined {
      let scope: Scope | undefined = this.current_scope;

      while (scope) {
         if (scope.type_parameters.has(name)) {
            return scope.type_parameters.get(name);
         }

         scope = scope.parent;
      }

      return;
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