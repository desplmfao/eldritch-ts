'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/builder/builder-core-middleware-runner/src/transform.ts
 */

import { default as path } from 'node:path';

import { Visitor } from '@swc/core/Visitor';
import * as swc from '@swc/core/index';

import type { IBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';

import { apply_code_transformations_fast, type CodeTransformation } from '@eldritch-engine/utils/std/string';
import { find_nearest_sequence, CORRECTION_SEARCH_RADIUS } from '@eldritch-engine/utils/safe_replace';

import { PLUGIN_NAME } from '@self/constants';

export interface DistributedEnumTransformOptions {
   /** */
   parser_options: swc.ParseOptions;
   /** */
   verbose?: boolean;
}

export class DistributedEnumTransformVisitor extends Visitor {
   readonly transformations: CodeTransformation[] = [];
   readonly registry: IBuildTimeRegistry;
   readonly file_path: string;
   readonly source_code: string;

   file_span_start: number = 0;

   readonly injected_imports = new Set<string>();

   constructor(
      registry: IBuildTimeRegistry,
      file_path: string,
      source_code: string
   ) {
      super();

      this.registry = registry;
      this.file_path = file_path;
      this.source_code = source_code;
   }

   override visitModule(module: swc.Module): swc.Module {
      this.file_span_start = module.span.start;

      return super.visitModule(module) as swc.Module;
   }

   override visitExportDeclaration(decl: swc.ExportDeclaration): swc.ModuleDeclaration {
      if (decl.declaration.type === 'TsEnumDeclaration') {
         const enum_decl = decl.declaration;
         const canonical_id = `${this.file_path}::${enum_decl.id.value}`;

         if (this.registry.distributed_definitions.has(canonical_id)) {
            const start = decl.span.start - this.file_span_start;
            const end = decl.span.end - this.file_span_start;

            const anchor = this.source_code.substring(start, end);

            this.transformations.push({
               start,
               end,
               text: '',
               anchor
            });

            const aggregator_name = this.registry.distributed_definitions.get(canonical_id)!;

            this.injected_imports.add(aggregator_name);

            return decl;
         }
      }

      return super.visitExportDeclaration(decl);
   }

   override visitTsEnumDeclaration(decl: swc.TsEnumDeclaration): swc.Declaration {
      const canonical_id = `${this.file_path}::${decl.id.value}`;

      if (this.registry.distributed_definitions.has(canonical_id)) {
         const start = decl.span.start - this.file_span_start;
         const end = decl.span.end - this.file_span_start;

         const anchor = this.source_code.substring(start, end);

         this.transformations.push({
            start,
            end,
            text: '',
            anchor
         });

         const aggregator_name = this.registry.distributed_definitions.get(canonical_id)!;

         this.injected_imports.add(aggregator_name);

         return decl;
      }

      return super.visitTsEnumDeclaration(decl) as swc.Declaration;
   }

   override visitImportDeclaration(decl: swc.ImportDeclaration): swc.ImportDeclaration {
      const kept_specifiers: string[] = [];

      let has_removed_specifiers = false;

      for (const specifier of decl.specifiers) {
         if (specifier.type === 'ImportSpecifier') {
            const local_name = specifier.local.value;

            const original_name = specifier.imported
               ? (specifier.imported.type === 'Identifier' ? specifier.imported.value : specifier.imported.value)
               : local_name;

            const resolved = this.registry.resolve_canonical_identifier(local_name, this.file_path);
            const canonical_id = `${resolved.file_path}::${resolved.name}`;

            if (this.registry.distributed_definitions.has(canonical_id)) {
               has_removed_specifiers = true;
            } else {
               if (original_name !== local_name) {
                  kept_specifiers.push(`${original_name} as ${local_name}`);
               } else {
                  kept_specifiers.push(local_name);
               }
            }
         } else if (specifier.type === 'ImportDefaultSpecifier') {
            const local_name = specifier.local.value;

            kept_specifiers.push(local_name);
         } else if (specifier.type === 'ImportNamespaceSpecifier') {
            kept_specifiers.push(`* as ${specifier.local.value}`);
         }
      }

      if (has_removed_specifiers) {
         const start = decl.span.start - this.file_span_start;
         const end = decl.span.end - this.file_span_start;
         const anchor = this.source_code.substring(start, end);

         if (kept_specifiers.length === 0) {
            this.transformations.push({
               start,
               end,
               text: '',
               anchor
            });
         } else {
            const source = decl.source.value;

            const new_text = `import { ${kept_specifiers.join(', ')} } from '${source}';`;

            this.transformations.push({
               start,
               end,
               text: new_text,
               anchor
            });
         }
      }

      return decl;
   }

   override visitMemberExpression(expr: swc.MemberExpression): swc.MemberExpression {
      if (
         expr.object.type === 'Identifier'
         && expr.property.type === 'Identifier'
      ) {
         const enum_name = expr.object.value;
         const member_name = expr.property.value;

         const resolved = this.registry.resolve_canonical_identifier(enum_name, this.file_path);
         const canonical_id = `${resolved.file_path}::${resolved.name}`;
         const aggregator_name = this.registry.distributed_definitions.get(canonical_id);

         if (aggregator_name) {
            const relative_path = path.relative(this.registry.project_root_path, resolved.file_path);
            const sanitized_path = relative_path.replace(/[^a-zA-Z0-9_]/g, '_');
            const global_key = `${sanitized_path}__${resolved.name}__${member_name}`;

            this.injected_imports.add(aggregator_name);

            const start = expr.span.start - this.file_span_start;
            const end = expr.span.end - this.file_span_start;
            const anchor = this.source_code.substring(start, end);

            this.transformations.push({
               start,
               end,
               text: `${aggregator_name}.${global_key}`,
               anchor
            });

            return expr;
         }
      }

      return super.visitMemberExpression(expr);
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

export async function apply_distributed_enum_transform(
   code: string,
   registry: IBuildTimeRegistry,
   file_path: string,
   internal_views_path: string,
   options: DistributedEnumTransformOptions
): Promise<string> {
   const { verbose = false } = options;

   try {
      const ast: swc.Module = await swc.parse(code, options.parser_options);

      const visitor = new DistributedEnumTransformVisitor(registry, file_path, code);
      visitor.visitModule(ast);

      if (visitor.transformations.length === 0) {
         return code;
      }

      const code_bytes = new TextEncoder().encode(code);
      const corrected_transformations: CodeTransformation[] = [];

      for (const t of visitor.transformations) {
         const anchor_bytes = new TextEncoder().encode(t.anchor);

         const found_idx = find_nearest_sequence(
            code_bytes,
            anchor_bytes,
            t.start,
            CORRECTION_SEARCH_RADIUS
         );

         if (found_idx !== null) {
            const original_length = t.end - t.start;

            if (
               verbose
               && found_idx !== t.start
            ) {
               console.debug(`[${PLUGIN_NAME}] corrected span drift in ${path.basename(file_path)}: [${t.start}, ${t.end}] -> [${found_idx}, ${found_idx + original_length}]`);
            }

            corrected_transformations.push({
               start: found_idx,
               end: found_idx + original_length,
               text: t.text
            });
         } else {
            if (verbose) {
               console.warn(`[${PLUGIN_NAME}] could not find anchor '${t.anchor}' near ${t.start} in ${file_path}. using reported span.`);
            }

            corrected_transformations.push({
               start: t.start,
               end: t.end,
               text: t.text
            });
         }
      }

      let transformed_code = apply_code_transformations_fast(code, corrected_transformations);

      if (visitor.injected_imports.size > 0) {
         const absolute_internal_path = path.resolve(registry.project_root_path, internal_views_path);

         let relative_import_path = path.relative(path.dirname(file_path), absolute_internal_path);

         if (!relative_import_path.startsWith('.')) {
            relative_import_path = `./${relative_import_path}`;
         }

         relative_import_path = relative_import_path.replace(/\.ts$/, '');

         const import_stmt = `import { ${Array.from(visitor.injected_imports).join(', ')} } from '${relative_import_path}';\n`;

         transformed_code = import_stmt + transformed_code;
      }

      if (verbose) {
         console.debug(`[${PLUGIN_NAME}] distributed enum transform applied to ${path.basename(file_path)}`);
      }

      return transformed_code;
   } catch (e) {
      const message = `[${PLUGIN_NAME}] error during distributed enum transform for ${file_path}`;

      console.error(message, e);
      throw new Error(message, { cause: e });
   }
}