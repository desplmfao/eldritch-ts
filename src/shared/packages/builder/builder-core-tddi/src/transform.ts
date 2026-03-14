'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/builder/builder-core-tddi/src/transform.ts
 */

import { default as path } from 'node:path';

import * as swc from '@swc/core/index';

import { default_logger } from '@eldritch-engine/logger-core/logger';
import { apply_code_transformations_fast, type CodeTransformation } from '@eldritch-engine/utils/std/string';
import { find_nearest_sequence, CORRECTION_SEARCH_RADIUS } from '@eldritch-engine/utils/safe_replace';

import type { ImportInfo } from '@eldritch-engine/type-utils/tddi/index';
import type { IInjectionGenerator } from '@eldritch-engine/type-utils/tddi/generator';

import { ImportVisitor } from '@eldritch-engine/guerrero-core/builder/visitors/import_visitor';
import { resolve_type_marker_recursive } from '@eldritch-engine/guerrero-core/builder/utils';

import { TDDIVisitor } from '@self/swc/visitor';

import { generate_tddi_code } from '@self/codegen';
import { map_dist_to_src, SWC_PARSER_OPTIONS } from '@self/utils';

import { InjectionGeneratorRegistry } from '@self/generators/registry';
import type { IBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';

export interface TDDITransformOptions {
   absolute_file_path: string;
   project_root_path: string;
   verbose?: boolean;
   underlying_name: string;
   custom_generators?: IInjectionGenerator[];
   build_registry?: IBuildTimeRegistry;
   import_map?: Map<string, string>;
}

export const parsed_file_cache = new Map<string, swc.Module>();

async function resolve_imports(
   visitor: ImportVisitor,
   file_path: string,
   project_root: string
): Promise<void> {
   const resolution_promises = visitor.imports.map(
      async (imp) => {
         try {
            const resolved = require.resolve(
               imp.source_path,
               {
                  paths: [
                     path.dirname(file_path),
                     project_root
                  ]
               }
            );

            if (path.isAbsolute(resolved)) {
               imp.resolved_path = resolved;
               imp.resolved_source_path = map_dist_to_src(resolved);
            } else {
               imp.resolved_path = resolved;
               imp.resolved_source_path = resolved;
            }
         } catch (e) {
            if (imp.source_path.startsWith('.')) {
               console.warn(`could not resolve import '${imp.source_path}' in '${file_path}'`);
            }
         }

         return imp;
      }
   );

   await Promise.all(resolution_promises);
}

export async function parse_file_cached(file_path: string): Promise<swc.Module> {
   if (parsed_file_cache.has(file_path)) {
      return parsed_file_cache.get(file_path)!;
   }

   const code = await Bun.file(file_path).text();
   const ast = await swc.parse(code, SWC_PARSER_OPTIONS);

   parsed_file_cache.set(file_path, ast);

   return ast;
}

// TODO: deduplicate properly
export async function resolve_type_marker(
   type_name: string,
   importer_file_path: string,
   importer_import_map: Map<string, ImportInfo>,
   marker_key: string
): Promise<boolean> {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   const import_resolver = async (
      name_to_resolve: string,
      from_file_path: string
   ): Promise<[string, swc.Module, string] | undefined> => {
      const map_to_use = from_file_path === importer_file_path ? importer_import_map : null;
      const import_info = map_to_use?.get(name_to_resolve);

      if (import_info?.resolved_source_path) {
         try {
            const next_ast = await parse_file_cached(import_info.resolved_source_path);
            const original_name = import_info.named_imports.find(i => i.local_name === name_to_resolve)?.original_name ?? name_to_resolve;

            return [
               original_name,
               next_ast,
               import_info.resolved_source_path
            ];
         } catch (e) {
            logger.warn(`could not parse ast for '${name_to_resolve}' from path '${import_info.resolved_source_path}'`);

            return;
         }
      }

      const current_ast = await parse_file_cached(from_file_path);

      return current_ast
         ? [
            name_to_resolve,
            current_ast,
            from_file_path
         ]
         : undefined;
   };

   return await resolve_type_marker_recursive(
      type_name,
      await parse_file_cached(importer_file_path),
      importer_file_path,
      import_resolver,
      marker_key
   );
}

export async function apply_tddi_transform(
   code: string,
   options: TDDITransformOptions
): Promise<string | undefined> {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   const { custom_generators, build_registry, import_map } = options;

   try {
      const ast = await swc.parse(code, SWC_PARSER_OPTIONS);

      const import_visitor = new ImportVisitor();
      import_visitor.visitModule(ast);

      await resolve_imports(import_visitor, options.absolute_file_path, options.project_root_path);

      const generator_registry = new InjectionGeneratorRegistry(custom_generators, build_registry, import_map);
      const valid_tddi_marker_names = new Set<string>();
      const all_imported_names = new Set(import_visitor.imports_map.keys());

      for (const imported_name of all_imported_names) {
         if (generator_registry.get(imported_name)) {
            if (
               await resolve_type_marker(
                  imported_name,
                  options.absolute_file_path,
                  import_visitor.imports_map,
                  options.underlying_name
               )
            ) {
               valid_tddi_marker_names.add(imported_name);
            }
         }
      }

      const tddi_visitor = new TDDIVisitor(
         code,
         import_visitor.imports_map,
         valid_tddi_marker_names,
         options.absolute_file_path,
         custom_generators,
         build_registry
      );

      tddi_visitor.visitModule(ast);

      let raw_transformations = tddi_visitor.transformations;
      let transformed_code = code;

      if (raw_transformations.length > 0) {
         const code_bytes = new TextEncoder().encode(code);
         const corrected_transformations: CodeTransformation[] = [];

         for (const t of raw_transformations) {
            if (!t.anchor) {
               logger.warn(`transformation without anchor detected in ${options.absolute_file_path}. this is unsafe and will be rejected in future versions`);

               corrected_transformations.push(t);

               continue;
            }

            const original_length = t.end - t.start;
            const anchor_bytes = new TextEncoder().encode(t.anchor);

            const corrected_start = find_nearest_sequence(
               code_bytes,
               anchor_bytes,
               t.start,
               CORRECTION_SEARCH_RADIUS
            );

            if (corrected_start !== null) {
               const offset_diff = corrected_start - t.start;

               if (
                  offset_diff !== 0
                  && options.verbose
               ) {
                  logger.trace(`corrected span drift in ${path.basename(options.absolute_file_path)}: [${t.start}, ${t.end}] -> [${corrected_start}, ${corrected_start + (t.end - t.start)}]`);
               }

               const range_len = t.end - t.start;

               corrected_transformations.push({
                  start: corrected_start,
                  end: corrected_start + range_len,
                  text: t.text
               });
            } else {
               const logger = default_logger.get_namespaced_logger('<namespace>');

               {
                  const message = `could not find anchor sequence '${t.anchor}' near ${t.start} in ${options.absolute_file_path}. span alignment is likely corrupt`;

                  logger.error(message);
                  throw new Error(message);
               }
            }
         }

         transformed_code = apply_code_transformations_fast(code, corrected_transformations);
      }

      const collected_metadata = tddi_visitor.get_collected_metadata();

      if (
         Object.keys(collected_metadata).length > 0
         || tddi_visitor.extra_imports.size > 0
      ) {
         const generated_code = generate_tddi_code(
            options.absolute_file_path,
            collected_metadata,
            import_visitor.imports_map,
            generator_registry,
            tddi_visitor.extra_imports
         );

         if (generated_code.trim() !== '') {
            transformed_code += '\n' + generated_code;
         }
      }

      if (transformed_code === code) {
         return;
      }

      return transformed_code;
   } catch (e) {
      const message = `failed to process '${options.absolute_file_path}'\n${e instanceof Error ? e.message : String(e)}`;

      logger.critical(message);
      throw new Error(message, { cause: e });
   }
}