'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/builder/builder-core-tddi/src/swc/visitor.ts
 */

import { Visitor } from '@swc/core/Visitor';
import type * as swc from '@swc/core/index';

import type { FileTDDIMetadata, ImportInfo, MethodTDDIMetadata, TDDIMetadata } from '@eldritch-engine/type-utils/tddi/index';
import type { IInjectionGenerator } from '@eldritch-engine/type-utils/tddi/generator';
import type { CodeTransformation } from '@eldritch-engine/utils/std/string';

import { InjectionGeneratorRegistry } from '@self/generators/registry';
import type { IBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';

export const TDDI_MARKER_PROP_NAME = 'z_$tddi';

export class LocalCallFinder extends Visitor {
   local_calls = new Set<string>();

   override visitCallExpression(expr: swc.CallExpression): swc.Expression {
      if (
         expr.callee.type === 'MemberExpression'
         && expr.callee.object.type === 'ThisExpression'
         && expr.callee.property.type === 'Identifier'
      ) {
         this.local_calls.add(expr.callee.property.value);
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

export class MethodSignatureScanner extends Visitor {
   method_context_requirements = new Map<string, string[]>();
   parent_visitor: TDDIVisitor;

   constructor(parent: TDDIVisitor) {
      super();
      this.parent_visitor = parent;
   }

   override visitClassMethod(method: swc.ClassMethod): swc.ClassMethod {
      if (method.key.type !== 'Identifier') {
         return method;
      }

      const method_name = method.key.value;
      const requirements = new Set<string>();

      for (let i = 0; i < method.function.params.length; i++) {
         const param = method.function.params[i]!;
         const pat = param.pat;

         if (pat.type === 'Identifier') {
            const pat_id = pat as swc.Identifier;

            // @ts-expect-error
            const type_node = pat_id.typeAnnotation?.typeAnnotation;

            if (type_node) {
               const meta = this.parent_visitor.z_$process_parameter(type_node, i);

               if (meta) {
                  const gen = this.parent_visitor.z_$generator_registry.get(meta.marker_type_name);

                  if (
                     gen
                     && gen.get_required_parameters
                  ) {
                     const reqs = gen.get_required_parameters(meta);

                     for (const req of reqs) {
                        requirements.add(req);
                     }
                  }
               }
            }
         }
      }

      if (requirements.size > 0) {
         this.method_context_requirements.set(method_name, Array.from(requirements));
      }

      return method;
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

export class TDDIVisitor extends Visitor {
   z_$file_metadata: FileTDDIMetadata = {};
   z_$import_map: Map<string, ImportInfo>;
   z_$generator_registry: InjectionGeneratorRegistry;
   z_$valid_tddi_marker_names: ReadonlySet<string>;
   z_$current_class_name?: string;
   z_$context_file_path: string;
   z_$ast_start_span: number = 0;
   z_$source_code: string;

   z_$current_class_local_calls: Set<string> = new Set();
   z_$method_context_requirements: Map<string, string[]> = new Map();

   transformations: CodeTransformation[] = [];
   extra_imports: Set<string> = new Set();

   constructor(
      source_code: string,
      import_map: Map<string, ImportInfo>,
      valid_tddi_marker_names: ReadonlySet<string>,
      context_file_path: string,
      custom_generators?: IInjectionGenerator[],
      build_registry?: IBuildTimeRegistry
   ) {
      super();

      this.z_$source_code = source_code;
      this.z_$import_map = import_map;
      this.z_$valid_tddi_marker_names = valid_tddi_marker_names;
      this.z_$context_file_path = context_file_path;
      this.z_$generator_registry = new InjectionGeneratorRegistry(custom_generators, build_registry);
   }

   get_collected_metadata(): Readonly<FileTDDIMetadata> {
      return this.z_$file_metadata;
   }

   override visitModule(module: swc.Module): swc.Module {
      this.z_$ast_start_span = module.span.start;

      return super.visitModule(module);
   }

   override visitClassDeclaration(
      decl: swc.ClassDeclaration
   ): swc.ClassDeclaration {
      this.z_$current_class_name = decl.identifier.value;

      const call_finder = new LocalCallFinder();
      call_finder.visitClassDeclaration(decl);
      this.z_$current_class_local_calls = call_finder.local_calls;

      const sig_scanner = new MethodSignatureScanner(this);
      sig_scanner.visitClassDeclaration(decl);
      this.z_$method_context_requirements = sig_scanner.method_context_requirements;

      super.visitClassDeclaration(decl);

      this.z_$current_class_name = undefined;
      this.z_$current_class_local_calls.clear();
      this.z_$method_context_requirements.clear();

      return decl;
   }

   override visitClassProperty(prop: swc.ClassProperty): swc.ClassProperty {
      if (
         this.z_$current_class_name
         && prop.key.type === 'Identifier'
         && prop.typeAnnotation
      ) {
         const prop_name = prop.key.value;
         const type_node = prop.typeAnnotation.typeAnnotation;

         const metadata = this.z_$process_parameter(type_node, 0);

         if (metadata) {
            this.z_$ensure_class_metadata();
            this.z_$file_metadata[this.z_$current_class_name]!.properties[prop_name] = metadata;
         }
      }

      return prop;
   }

   override visitClassMethod(method: swc.ClassMethod): swc.ClassMethod {
      if (
         !this.z_$current_class_name
         || method.key.type !== 'Identifier'
      ) {
         return method;
      }

      const method_name = method.key.value;
      const is_local_helper = this.z_$current_class_local_calls.has(method_name);

      const param_injections: {
         index: number,
         meta: TDDIMetadata,
         param_name: string,
         span: swc.Span;
      }[] = [];

      const preserved_params: string[] = [];

      let first_marker_index = -1;

      for (let i = 0; i < method.function.params.length; i++) {
         const param = method.function.params[i]!;
         const pat = param.pat;

         if (pat.type === 'Identifier') {
            const pat_id = pat as swc.Identifier;

            // @ts-expect-error - i love swc
            const type_node = pat_id.typeAnnotation?.typeAnnotation;

            const meta = type_node
               ? this.z_$process_parameter(type_node, i)
               : undefined;

            if (meta) {
               if (first_marker_index === -1) {
                  first_marker_index = i;
               }
               param_injections.push({
                  index: i,
                  meta,
                  param_name: pat_id.value,
                  span: param.span
               });
            } else {
               if (first_marker_index !== -1) {
                  throw new Error(`garbage parameter '${pat_id.value}' found after tddi markers in ${this.z_$current_class_name}.${method_name}`);
               }

               preserved_params.push(pat_id.value);
            }
         } else {
            if (first_marker_index !== -1) {
               throw new Error(`complex parameter pattern found after tddi markers in ${this.z_$current_class_name}.${method_name}`);
            }
         }
      }

      if (param_injections.length > 0) {
         const can_inline = param_injections.every(item => {
            const gen = this.z_$generator_registry.get(item.meta.marker_type_name);

            return gen
               && (
                  gen.generate_injection_statement
                  || gen.generate_expression
               );
         });

         if (can_inline) {
            const required_param_set = new Set<string>(preserved_params);

            for (const item of param_injections) {
               const gen = this.z_$generator_registry.get(item.meta.marker_type_name)!;

               if (gen.get_required_parameters) {
                  const reqs = gen.get_required_parameters(item.meta);

                  for (const r of reqs) {
                     required_param_set.add(r);
                  }
               }

               const req_imports = gen.get_required_imports(item.meta, this.z_$generator_registry);

               for (const imp of req_imports) {
                  this.extra_imports.add(imp);
               }

               if (gen.process_method_body) {
                  const body_transforms = gen.process_method_body(
                     method,
                     //
                     item.param_name,
                     item.meta,
                     //
                     this.z_$source_code,
                     this.z_$generator_registry,
                     this.z_$ast_start_span
                  );

                  if (body_transforms) {
                     this.transformations.push(...body_transforms as CodeTransformation[]);
                  }
               }
            }

            if (!is_local_helper) {
               this.z_$ensure_class_metadata();

               const injections_code = param_injections
                  .map((item) => {
                     const gen = this.z_$generator_registry.get(item.meta.marker_type_name)!;

                     if (gen.generate_injection_statement) {
                        return gen.generate_injection_statement(item.param_name, item.meta, this.z_$generator_registry);
                     }

                     const expression = gen.generate_expression!(item.meta, this.z_$generator_registry);

                     return `const ${item.param_name} = ${expression};`;
                  })
                  .join('\n      ');

               const method_key_end = method.key.span.end - this.z_$ast_start_span;

               const open_paren_idx = this.z_$source_code.indexOf('(', method_key_end);
               const close_paren_idx = this.z_$source_code.indexOf(')', open_paren_idx);

               if (
                  open_paren_idx !== -1
                  && close_paren_idx !== -1
               ) {
                  const final_params = [...required_param_set];
                  const full_param_list_anchor = this.z_$source_code.substring(open_paren_idx + 1, close_paren_idx);

                  this.transformations.push({
                     start: open_paren_idx + 1,
                     end: close_paren_idx,
                     text: final_params.join(', '),
                     anchor: full_param_list_anchor
                  });

                  if (method.function.body) {
                     const body_start = method.function.body.span.start - this.z_$ast_start_span;
                     const body_open_brace_idx = this.z_$source_code.indexOf('{', body_start - 1);

                     if (body_open_brace_idx !== -1) {
                        this.transformations.push({
                           start: body_open_brace_idx,
                           end: body_open_brace_idx + 1,
                           text: `{\n      ${injections_code}`,
                           anchor: '{'
                        });
                     }
                  }
               }

               this.z_$file_metadata[this.z_$current_class_name]!.methods[method_name] = {};
            } else {
               const requirements = this.z_$method_context_requirements.get(method_name);

               if (
                  requirements
                  && requirements.length > 0
               ) {
                  const search_start = method.key.span.end - this.z_$ast_start_span;
                  const open_paren_idx = this.z_$source_code.indexOf('(', search_start);

                  if (open_paren_idx !== -1) {
                     const params_exist = method.function.params.length > 0;
                     const text_to_insert = requirements.join(', ') + (params_exist ? ', ' : '');

                     this.transformations.push({
                        start: open_paren_idx,
                        end: open_paren_idx + 1,
                        text: `(${text_to_insert}`,
                        anchor: '('
                     });
                  }
               }
            }
         } else {
            if (!is_local_helper) {
               this.z_$ensure_class_metadata();

               const method_metadata: MethodTDDIMetadata = {};

               for (const item of param_injections) {
                  method_metadata[item.index] = item.meta;
               }

               this.z_$file_metadata[this.z_$current_class_name]!.methods[method_name] = method_metadata;
            }
         }
      }

      if (method.function.body) {
         method.function.body = this.visitBlockStatement(method.function.body);
      }

      return method;
   }

   override visitCallExpression(expr: swc.CallExpression): swc.Expression {
      if (
         expr.callee.type === 'MemberExpression'
         && expr.callee.object.type === 'ThisExpression'
         && expr.callee.property.type === 'Identifier'
      ) {
         const method_name = expr.callee.property.value;
         const requirements = this.z_$method_context_requirements.get(method_name);

         if (
            requirements
            && requirements.length > 0
         ) {
            let search_start = expr.callee.span.end - this.z_$ast_start_span;

            if (expr.typeArguments) {
               search_start = expr.typeArguments.span.end - this.z_$ast_start_span;
            }

            const open_paren_idx = this.z_$source_code.indexOf('(', search_start);

            if (open_paren_idx !== -1) {
               const args_exist = expr.arguments.length > 0;
               const text_to_insert = requirements.join(', ') + (args_exist ? ', ' : '');

               this.transformations.push({
                  start: open_paren_idx,
                  end: open_paren_idx + 1,
                  text: `(${text_to_insert}`,
                  anchor: '('
               });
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

   override visitTsType(
      node: swc.TsType
   ): swc.TsType {
      return node;
   }

   z_$process_parameter(
      type_node: swc.TsType,
      param_index: number
   ): TDDIMetadata | undefined {
      if (
         type_node.type === 'TsTypeReference'
         && type_node.typeName.type === 'Identifier'
      ) {
         const name = type_node.typeName.value;
         let generator = this.z_$generator_registry.get(name);

         if (!generator && this.z_$generator_registry.build_registry) {
            let current_node: swc.TsType = type_node;
            const visited = new Set<string>();

            while (
               current_node.type === 'TsTypeReference'
               && current_node.typeName.type === 'Identifier'
            ) {
               const lookup_name = current_node.typeName.value;

               if (visited.has(lookup_name)) {
                  break;
               }

               visited.add(lookup_name);

               const resolved = this.z_$generator_registry.resolve_type_definition(lookup_name, this.z_$context_file_path);

               if (resolved) {
                  current_node = resolved;

                  if (
                     current_node.type === 'TsTypeReference'
                     && current_node.typeName.type === 'Identifier'
                  ) {
                     const next_name = current_node.typeName.value;
                     const next_gen = this.z_$generator_registry.get(next_name);

                     if (next_gen) {
                        return next_gen.generate_metadata(type_node as swc.TsTypeReference, param_index, this.z_$import_map, this.z_$generator_registry, this.z_$context_file_path);
                     }
                  }
               } else {
                  break;
               }
            }
         }

         if (generator) {
            return generator.generate_metadata(type_node as swc.TsTypeReference, param_index, this.z_$import_map, this.z_$generator_registry, this.z_$context_file_path);
         }
      }

      if (
         type_node.type === 'TsIntersectionType'
         || type_node.type === 'TsUnionType'
      ) {
         for (const t of type_node.types) {
            const result = this.z_$process_parameter(t, param_index);

            if (result) {
               return result;
            }
         }
      }

      if (type_node.type === 'TsParenthesizedType') {
         return this.z_$process_parameter(type_node.typeAnnotation, param_index);
      }

      return;
   }

   z_$ensure_class_metadata(): void {
      if (!this.z_$current_class_name) {
         return;
      }

      if (!this.z_$file_metadata[this.z_$current_class_name]) {
         this.z_$file_metadata[this.z_$current_class_name] = {
            methods: {},
            properties: {}
         };
      }
   }
}