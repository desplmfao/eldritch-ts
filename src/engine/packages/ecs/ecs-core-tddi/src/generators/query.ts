'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core-tddi/src/generators/query.ts
 */

import { Visitor } from '@swc/core/Visitor';
import type * as swc from '@swc/core/index';

import { apply_code_transformations_fast } from '@eldritch-engine/utils/std/string';

import type { ImportInfo, TDDIMetadata } from '@eldritch-engine/type-utils/tddi/index';
import type { IInjectionGenerator, IInjectionGeneratorRegistry, GeneratorCodeTransformation } from '@eldritch-engine/type-utils/tddi/generator';

export interface QueryComponentInfo {
   /** the name of the component class constructor */
   component_ctor: string;

   /** whether the component was requested as readonly */
   is_readonly: boolean;

   /** whether the component is optional (Option<T>) */
   is_optional: boolean;

   /** 
    * an ordered list of relationship component names to traverse
    *
    * if defined, this component is fetched from the target of these relationships
    */
   relation_ctors: string[];
}

export interface QueryFilterMetadata {
   /** components that must be present */
   with: string[];
   /** groups of components where at least one from each group must be present */
   with_or: string[][];
   /** components that are checked for existence but don't filter the archetype */
   with_optional: string[];

   /** components that must be absent */
   without: string[];
   /** groups of components where none from each group can be present */
   without_or: string[][];
   /** excluded components that are optional */
   without_optional: string[];

   /** components that must have been added this tick */
   added: string[];
   /** groups where at least one component must have been added this tick */
   added_or: string[][];
   /** components checked for addition but don't filter the results */
   added_optional: string[];

   /** components that must have been modified this tick */
   mutated: string[];
   /** groups where at least one component must have been modified this tick */
   mutated_or: string[][];
   /** components checked for modification but don't filter the results */
   mutated_optional: string[];

   /** components that must have been removed this tick */
   removed: string[];
   /** groups where at least one component must have been removed this tick */
   removed_or: string[][];
   /** components checked for removal but don't filter the results */
   removed_optional: string[];
}

export interface QueryMetadata extends TDDIMetadata {
   injection_type: 'ecs:inject:query';
   /** the primary components to retrieve data for */
   components: QueryComponentInfo[];
   /** granular filter dimension buckets */
   filters: QueryFilterMetadata;
}

export class LoopBodyAnalyzer extends Visitor {
   has_return = false;
   has_unsafe_break = false;
   has_unsafe_continue = false;
   is_async = false;

   local_transforms: { start: number, end: number, text: string; }[] = [];

   loop_depth = 0;
   switch_depth = 0;

   constructor(
      private ast_start_span: number
   ) {
      super();
   }

   override visitReturnStatement(stmt: swc.ReturnStatement): swc.ReturnStatement {
      this.has_return = true;

      return stmt;
   }

   override visitBreakStatement(stmt: swc.BreakStatement): swc.Statement {
      if (stmt.label) {
         this.has_unsafe_break = true;
      } else {
         if (
            this.loop_depth === 0
            && this.switch_depth === 0
         ) {
            this.local_transforms.push({
               start: stmt.span.start - this.ast_start_span,
               end: stmt.span.end - this.ast_start_span,
               text: 'return false;'
            });
         }
      }

      return stmt;
   }

   override visitContinueStatement(stmt: swc.ContinueStatement): swc.Statement {
      if (stmt.label) {
         this.has_unsafe_continue = true;
      } else {
         if (this.loop_depth === 0) {
            this.local_transforms.push({
               start: stmt.span.start - this.ast_start_span,
               end: stmt.span.end - this.ast_start_span,
               text: 'return;'
            });
         }
      }

      return stmt;
   }

   override visitAwaitExpression(expr: swc.AwaitExpression): swc.Expression {
      this.is_async = true;

      return super.visitAwaitExpression(expr);
   }

   override visitForStatement(stmt: swc.ForStatement): swc.Statement {
      this.loop_depth++;
      const res = super.visitForStatement(stmt);
      this.loop_depth--;

      return res;
   }

   override visitForOfStatement(stmt: swc.ForOfStatement): swc.Statement {
      this.loop_depth++;
      const res = super.visitForOfStatement(stmt);
      this.loop_depth--;

      return res;
   }

   override visitForInStatement(stmt: swc.ForInStatement): swc.Statement {
      this.loop_depth++;
      const res = super.visitForInStatement(stmt);
      this.loop_depth--;

      return res;
   }

   override visitWhileStatement(stmt: swc.WhileStatement): swc.Statement {
      this.loop_depth++;
      const res = super.visitWhileStatement(stmt);
      this.loop_depth--;

      return res;
   }

   override visitDoWhileStatement(stmt: swc.DoWhileStatement): swc.Statement {
      this.loop_depth++;
      const res = super.visitDoWhileStatement(stmt);
      this.loop_depth--;

      return res;
   }

   override visitSwitchStatement(stmt: swc.SwitchStatement): swc.Statement {
      this.switch_depth++;
      const res = super.visitSwitchStatement(stmt);
      this.switch_depth--;

      return res;
   }

   override visitFunctionDeclaration(decl: swc.FunctionDeclaration): swc.FunctionDeclaration {
      return decl;
   }

   override visitFunctionExpression(expr: swc.FunctionExpression): swc.FunctionExpression {
      return expr;
   }

   override visitArrowFunctionExpression(expr: swc.ArrowFunctionExpression): swc.ArrowFunctionExpression {
      return expr;
   }

   override visitClassDeclaration(decl: swc.ClassDeclaration): swc.ClassDeclaration {
      return decl;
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

export class QueryLoopRewriter extends Visitor {
   readonly transformations: GeneratorCodeTransformation[] = [];

   readonly param_name: string;
   readonly source_code: string;
   readonly ast_start_span: number;
   readonly component_count: number;

   constructor(
      param_name: string,
      source_code: string,
      ast_start_span: number,
      component_count: number
   ) {
      super();

      this.param_name = param_name;
      this.source_code = source_code;
      this.ast_start_span = ast_start_span;
      this.component_count = component_count;
   }

   override visitForOfStatement(node: swc.ForOfStatement): swc.Statement {
      if (
         node.right.type === 'Identifier'
         && node.right.value === this.param_name
      ) {
         this.process_loop(node);
      }

      return super.visitForOfStatement(node);
   }

   process_loop(node: swc.ForOfStatement) {
      const analyzer = new LoopBodyAnalyzer(this.ast_start_span);

      analyzer.visitStatement(node.body);

      if (
         analyzer.has_return
         || analyzer.has_unsafe_break
         || analyzer.has_unsafe_continue
      ) {
         return;
      }

      let pattern_text = '';

      if (node.left.type === 'VariableDeclaration') {
         const decl = node.left.declarations[0];

         if (
            decl
            && decl.id
         ) {
            // @ts-expect-error
            const start = decl.id.span.start - this.ast_start_span;
            // @ts-expect-error
            const end = decl.id.span.end - this.ast_start_span;

            pattern_text = this.source_code.substring(start, end);
         }
      } else {
         // @ts-expect-error
         const start = node.left.span.start - this.ast_start_span;
         // @ts-expect-error
         const end = node.left.span.end - this.ast_start_span;

         pattern_text = this.source_code.substring(start, end);
      }

      const body_span = node.body.span;
      const is_block = node.body.type === 'BlockStatement';

      const body_start_abs = body_span.start - this.ast_start_span;
      const body_end_abs = body_span.end - this.ast_start_span;

      const content_start = is_block ? body_start_abs + 1 : body_start_abs;
      const content_end = is_block ? body_end_abs - 1 : body_end_abs;

      const body_content = this.source_code.substring(content_start, content_end);

      const relative_transforms = analyzer.local_transforms.map(t => ({
         start: t.start - content_start,
         end: t.end - content_start,
         text: t.text
      }));

      const new_body_content = apply_code_transformations_fast(body_content, relative_transforms);

      const method = analyzer.is_async ? 'each_async' : 'each';
      const async_keyword = analyzer.is_async ? 'async ' : '';
      const await_keyword = analyzer.is_async ? 'await ' : '';

      const callback_args = [];
      const callback_tuple_elements = [];

      callback_args.push('e');

      for (let i = 0; i < this.component_count; i++) {
         callback_args.push(`c${i}`);
         callback_tuple_elements.push(`c${i}`);
      }

      const callback_args_str = callback_args.join(', ');
      const callback_tuple_str = `[e, [${callback_tuple_elements.join(', ')}]]`;

      // TODO: better tuple unrolling? for less memory
      const replacement = `${await_keyword}world.component_${method}(${this.param_name}.data[0], ${async_keyword}(${callback_args_str}) => { const ${pattern_text} = ${callback_tuple_str}; ${new_body_content} }, ${this.param_name}.data[1])`;

      const loop_start = node.span.start - this.ast_start_span;
      const loop_end = node.span.end - this.ast_start_span;

      // @ts-expect-error
      // FIXME: this is a horrible anchor check because it completely negates why anchors exist, but its whatever because it works currently lol
      const right_end = node.right.span.end - this.ast_start_span;
      const anchor_end = Math.min(right_end, loop_end);
      const anchor = this.source_code.substring(loop_start, anchor_end);

      this.transformations.push({
         start: loop_start,
         end: loop_end,
         text: replacement,
         anchor
      });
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

export class QueryGenerator implements IInjectionGenerator {
   readonly marker_name = 'Query';

   get_required_parameters(): string[] {
      return ['world'];
   }

   generate_metadata(
      type_node: swc.TsTypeReference,
      param_index: number,
      import_map: Map<string, ImportInfo>,
      registry: IInjectionGeneratorRegistry,
      context_file_path: string
   ): QueryMetadata | undefined {
      if (
         !type_node.typeParams
         || type_node.typeParams.params.length === 0
         || type_node.typeParams.params.length > 2
      ) {
         return;
      }

      const components_node = type_node.typeParams.params[0]!;
      const filters_node = type_node.typeParams.params[1];

      const components = this.z_$parse_component_list(components_node, import_map, registry, context_file_path);

      const filters: QueryFilterMetadata = {
         with: [],
         with_or: [],
         with_optional: [],
         //
         without: [],
         without_or: [],
         without_optional: [],
         //
         added: [],
         added_or: [],
         added_optional: [],
         //
         mutated: [],
         mutated_or: [],
         mutated_optional: [],
         //
         removed: [],
         removed_or: [],
         removed_optional: []
      };

      if (filters_node) {
         this.z_$parse_filter_recursive(filters_node, filters, 'with', registry, context_file_path);
      }

      if (!components) {
         return;
      }

      return {
         injection_type: 'ecs:inject:query',
         marker_type_name: this.marker_name,
         components,
         filters
      };
   }

   generate_expression(
      metadata: TDDIMetadata,
      registry: IInjectionGeneratorRegistry
   ): string {
      const meta = metadata as QueryMetadata;
      const f = meta.filters;

      const serialize_list = (list: string[]) =>
         list.length > 0
            ? `[${list.join(', ')}]`
            : '[]';

      const serialize_groups = (groups: string[][]) =>
         groups.length > 0
            ? `[${groups.map(g => `[${g.join(', ')}]`).join(', ')}]`
            : '[]';

      const filter_parts: string[] = [];

      if (f.with.length > 0) filter_parts.push(`with: ${serialize_list(f.with)}`);
      if (f.with_or.length > 0) filter_parts.push(`with_or: ${serialize_groups(f.with_or)}`);
      if (f.with_optional.length > 0) filter_parts.push(`with_optional: ${serialize_list(f.with_optional)}`);
      if (f.without.length > 0) filter_parts.push(`without: ${serialize_list(f.without)}`);
      if (f.without_or.length > 0) filter_parts.push(`without_or: ${serialize_groups(f.without_or)}`);
      if (f.without_optional.length > 0) filter_parts.push(`without_optional: ${serialize_list(f.without_optional)}`);
      if (f.added.length > 0) filter_parts.push(`added: ${serialize_list(f.added)}`);
      if (f.added_or.length > 0) filter_parts.push(`added_or: ${serialize_groups(f.added_or)}`);
      if (f.added_optional.length > 0) filter_parts.push(`added_optional: ${serialize_list(f.added_optional)}`);
      if (f.mutated.length > 0) filter_parts.push(`mutated: ${serialize_list(f.mutated)}`);
      if (f.mutated_or.length > 0) filter_parts.push(`mutated_or: ${serialize_groups(f.mutated_or)}`);
      if (f.mutated_optional.length > 0) filter_parts.push(`mutated_optional: ${serialize_list(f.mutated_optional)}`);
      if (f.removed.length > 0) filter_parts.push(`removed: ${serialize_list(f.removed)}`);
      if (f.removed_or.length > 0) filter_parts.push(`removed_or: ${serialize_groups(f.removed_or)}`);
      if (f.removed_optional.length > 0) filter_parts.push(`removed_optional: ${serialize_list(f.removed_optional)}`);

      const options_obj = `{ ${filter_parts.join(', ')} }`;

      const requests_str = meta.components
         .map((c) => {
            const rel_array = `[${c.relation_ctors.join(', ')}]`;

            return `{ ctor: ${c.component_ctor}, relations: ${rel_array}, is_optional: ${c.is_optional} }`;
         })
         .join(', ');

      return `{ data: [[${requests_str}], ${options_obj}] }`;
   }

   get_required_imports(
      metadata: TDDIMetadata,
      registry: IInjectionGeneratorRegistry
   ): Set<string> {
      const meta = metadata as QueryMetadata;
      const imports = new Set<string>();

      for (const component of meta.components) {
         imports.add(component.component_ctor);

         for (const rel of component.relation_ctors) {
            imports.add(rel);
         }
      }

      const f = meta.filters;

      const scan_groups_to_flat = (groups: string[][] | string[]) => {
         for (const name of groups.flat()) {
            imports.add(name);
         }
      };

      scan_groups_to_flat(f.with);
      scan_groups_to_flat(f.with_or);
      scan_groups_to_flat(f.with_optional);

      scan_groups_to_flat(f.without);
      scan_groups_to_flat(f.without_or);
      scan_groups_to_flat(f.without_optional);

      scan_groups_to_flat(f.added);
      scan_groups_to_flat(f.added_or);
      scan_groups_to_flat(f.added_optional);

      scan_groups_to_flat(f.mutated);
      scan_groups_to_flat(f.mutated_or);
      scan_groups_to_flat(f.mutated_optional);

      scan_groups_to_flat(f.removed);
      scan_groups_to_flat(f.removed_or);
      scan_groups_to_flat(f.removed_optional);

      return imports;
   }

   process_method_body(
      method_node: swc.ClassMethod,
      param_name: string,
      metadata: TDDIMetadata,
      source_code: string,
      registry: IInjectionGeneratorRegistry,
      ast_start_span: number
   ): GeneratorCodeTransformation[] {
      if (!method_node.function.body) {
         return [];
      }

      const q_meta = metadata as QueryMetadata;
      const comp_count = q_meta.components.length;

      const rewriter = new QueryLoopRewriter(
         param_name,
         source_code,
         ast_start_span,
         comp_count
      );

      rewriter.visitStatement(method_node.function.body);

      return rewriter.transformations;
   }

   z_$parse_component_list(
      node: swc.TsType,
      import_map: Map<string, ImportInfo>,
      registry: IInjectionGeneratorRegistry,
      context_file_path: string
   ): QueryComponentInfo[] | undefined {
      if (node.type === 'TsTupleType') {
         const components: QueryComponentInfo[] = [];

         for (const element of node.elemTypes) {
            const info = this.z_$parse_single_component_type(element.ty, import_map, registry, context_file_path);

            if (info) {
               components.push(info);
            } else {
               return;
            }
         }

         return components;
      }

      const single = this.z_$parse_single_component_type(node, import_map, registry, context_file_path);

      return single
         ? [single]
         : undefined;
   }

   z_$parse_single_component_type(
      type_ref: swc.TsType,
      import_map: Map<string, ImportInfo>,
      registry: IInjectionGeneratorRegistry,
      context_file_path: string,
      accumulated_relations: string[] = []
   ): QueryComponentInfo | undefined {
      let current_node = type_ref;

      let is_readonly = false;
      let is_optional = false;

      const visited = new Set<string>();

      while (
         current_node.type === 'TsTypeReference'
         && current_node.typeName.type === 'Identifier'
      ) {
         const name = current_node.typeName.value;

         if (name === 'Readonly') {
            is_readonly = true;

            if (current_node.typeParams?.params[0]) {
               current_node = current_node.typeParams.params[0];

               continue;
            }
         }

         if (name === 'Option') {
            is_optional = true;

            if (current_node.typeParams?.params[0]) {
               current_node = current_node.typeParams.params[0];

               continue;
            }
         }

         if (name === 'Related') {
            if (
               current_node.typeParams
               && current_node.typeParams.params.length === 2
            ) {
               const relation_node = current_node.typeParams.params[1]!;

               if (
                  relation_node.type === 'TsTypeReference'
                  && relation_node.typeName.type === 'Identifier'
               ) {
                  accumulated_relations.push(relation_node.typeName.value);
               }

               current_node = current_node.typeParams.params[0]!;

               continue;
            }
         }

         if (visited.has(name)) {
            break;
         }

         visited.add(name);

         const resolved = registry.resolve_type_definition(name, context_file_path);

         if (resolved) {
            current_node = resolved;

            continue;
         }

         break;
      }

      if (
         current_node.type === 'TsTypeReference'
         && current_node.typeName.type === 'Identifier'
      ) {
         return {
            component_ctor: current_node.typeName.value,
            is_readonly,
            is_optional,
            relation_ctors: accumulated_relations
         };
      }

      return;
   }

   z_$parse_filter_recursive(
      node: swc.TsType,
      metadata: QueryFilterMetadata,
      mode: 'with' | 'without' | 'added' | 'mutated' | 'removed',
      registry: IInjectionGeneratorRegistry,
      context_file_path: string
   ): void {
      if (node.type === 'TsTupleType') {
         for (const element of node.elemTypes) {
            this.z_$parse_filter_recursive(element.ty, metadata, mode, registry, context_file_path);
         }

         return;
      }

      if (
         node.type === 'TsTypeReference'
         && node.typeName.type === 'Identifier'
      ) {
         const marker = node.typeName.value;

         if (marker === 'With') {
            if (node.typeParams?.params[0]) {
               this.z_$parse_filter_recursive(node.typeParams.params[0], metadata, 'with', registry, context_file_path);
            }

            return;
         }

         if (marker === 'Without') {
            if (node.typeParams?.params[0]) {
               this.z_$parse_filter_recursive(node.typeParams.params[0], metadata, 'without', registry, context_file_path);
            }

            return;
         }

         if (marker === 'Added') {
            if (node.typeParams?.params[0]) {
               this.z_$parse_filter_recursive(node.typeParams.params[0], metadata, 'added', registry, context_file_path);
               this.z_$parse_filter_recursive(node.typeParams.params[0], metadata, 'with', registry, context_file_path);
            }

            return;
         }

         if (marker === 'Mutated') {
            if (node.typeParams?.params[0]) {
               this.z_$parse_filter_recursive(node.typeParams.params[0], metadata, 'mutated', registry, context_file_path);
               this.z_$parse_filter_recursive(node.typeParams.params[0], metadata, 'with', registry, context_file_path);
            }

            return;
         }

         if (marker === 'Removed') {
            if (node.typeParams?.params[0]) {
               this.z_$parse_filter_recursive(node.typeParams.params[0], metadata, 'removed', registry, context_file_path);
            }

            return;
         }

         if (marker === 'Option') {
            if (node.typeParams?.params[0]) {
               this.z_$parse_filter_recursive(node.typeParams.params[0], metadata, mode, registry, context_file_path);
               this.z_$move_last_to_optional(metadata, mode);
            }

            return;
         }

         if (marker === 'Or') {
            if (node.typeParams?.params[0]) {
               const or_group = this.z_$extract_flat_ctors(node.typeParams.params[0], registry, context_file_path);

               if (or_group.length > 0) {
                  (metadata[`${mode}_or` as keyof QueryFilterMetadata] as string[][]).push(or_group);
               }
            }

            return;
         }

         const resolved = registry.resolve_type_definition(marker, context_file_path);

         if (resolved) {
            this.z_$parse_filter_recursive(resolved, metadata, mode, registry, context_file_path);

            return;
         }

         const target_list = metadata[mode as keyof QueryFilterMetadata];

         if (Array.isArray(target_list)) {
            if (!(target_list as string[]).includes(marker)) {
               (target_list as string[]).push(marker);
            }
         }
      }
   }

   z_$move_last_to_optional(
      metadata: QueryFilterMetadata,
      mode: 'with' | 'without' | 'added' | 'mutated' | 'removed'
   ): void {
      const target_list = metadata[mode as keyof QueryFilterMetadata] as string[];

      if (target_list.length > 0) {
         const last = target_list.pop()!;

         (metadata[`${mode}_optional` as keyof QueryFilterMetadata] as string[]).push(last);
      }
   }

   z_$extract_flat_ctors(
      node: swc.TsType,
      registry: IInjectionGeneratorRegistry,
      context_file_path: string
   ): string[] {
      if (node.type === 'TsTupleType') {
         const ctors: string[] = [];

         for (const el of node.elemTypes) {
            ctors.push(...this.z_$extract_flat_ctors(el.ty, registry, context_file_path));
         }

         return ctors;
      }

      if (
         node.type === 'TsTypeReference'
         && node.typeName.type === 'Identifier'
      ) {
         const name = node.typeName.value;

         if (
            (
               name === 'Option'
               || name === 'Added'
               || name === 'Mutated'
               || name === 'Removed'
            )
            && node.typeParams?.params[0]
         ) {
            return this.z_$extract_flat_ctors(node.typeParams.params[0], registry, context_file_path);
         }

         const resolved = registry.resolve_type_definition(name, context_file_path);

         if (resolved) {
            return this.z_$extract_flat_ctors(resolved, registry, context_file_path);
         }

         return [name];
      }

      return [];
   }
}