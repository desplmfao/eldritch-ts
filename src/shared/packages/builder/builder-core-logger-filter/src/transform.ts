'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/builder/builder-core-logger-filter/src/transform.ts
 */

import { default as path } from 'node:path';

import * as swc from '@swc/core/index';

import { apply_code_transformations_fast, type CodeTransformation } from '@eldritch-engine/utils/std/string';
import { find_nearest_sequence, CORRECTION_SEARCH_RADIUS } from '@eldritch-engine/utils/safe_replace';

import { PLUGIN_NAME } from '@self/constants';
import type { LogFilterTransformOptions } from '@self/types';
import { LogFilterVisitor } from '@self/visitor';

export async function apply_log_filter_transform(
   code: string,
   options: LogFilterTransformOptions
): Promise<string> {
   const { verbose = false } = options;
   const file_path_for_logging = path.relative(options.project_root_path, options.absolute_file_path).split(path.sep).join('/');

   if (verbose) {
      console.debug(`[${PLUGIN_NAME}] applying log filter transform to: ${file_path_for_logging}`);
   }

   try {
      const ast: swc.Module = await swc.parse(code, options.parser_options);

      const log_filter_visitor = new LogFilterVisitor(
         options.filter_settings,
         options.package_info,
         options.absolute_file_path,
         options.project_root_path,
         code,
         verbose
      );

      log_filter_visitor.visitModule(ast);

      const visitor_transformations: CodeTransformation[] = [];

      for (const [name, decl] of log_filter_visitor.logger_declarations) {
         if (!decl.is_kept) {
            const start = decl.span.start - log_filter_visitor.ast_start_span;
            const end = decl.span.end - log_filter_visitor.ast_start_span;
            const length = end - start;

            visitor_transformations.push({
               start,
               end,
               text: ' '.repeat(length)
            });
         }
      }

      const all_transformations = [
         ...log_filter_visitor.transformations,
         ...visitor_transformations
      ];

      if (all_transformations.length === 0) {
         if (verbose) {
            console.debug(`[${PLUGIN_NAME}] no transformations needed for ${file_path_for_logging}`);
         }

         return code;
      }

      const code_bytes = new TextEncoder().encode(code);
      const corrected_transformations: CodeTransformation[] = [];

      for (const t of all_transformations) {
         const original_length = t.end - t.start;

         let corrected_start: number | null = null;

         if (t.anchor) {
            const anchor_bytes = new TextEncoder().encode(t.anchor);

            corrected_start = find_nearest_sequence(
               code_bytes,
               anchor_bytes,
               t.start,
               CORRECTION_SEARCH_RADIUS
            );
         }

         if (corrected_start === null) {
            const reported_slice = code_bytes.subarray(t.start, t.end);

            corrected_start = find_nearest_sequence(
               code_bytes,
               reported_slice,
               t.start,
               CORRECTION_SEARCH_RADIUS
            );
         }

         if (corrected_start !== null) {
            if (corrected_start !== t.start) {
               if (verbose) {
                  console.debug(`[${PLUGIN_NAME}] corrected span drift in ${file_path_for_logging}: [${t.start}, ${t.end}] -> [${corrected_start}, ${corrected_start + original_length}]`);
               }

               corrected_transformations.push({
                  start: corrected_start,
                  end: corrected_start + original_length,
                  text: t.text
               });
            } else {
               corrected_transformations.push(t);
            }
         } else {
            if (verbose) {
               console.warn(`[${PLUGIN_NAME}] could not find expected text/anchor sequence at ${t.start} for correction. proceeding with reported span.`);
            }

            corrected_transformations.push(t);
         }
      }

      const transformed_code = apply_code_transformations_fast(code, corrected_transformations);

      if (verbose) {
         console.debug(`[${PLUGIN_NAME}] log filter transform applied successfully to ${file_path_for_logging} (${corrected_transformations.length} changes)`);
      }

      return transformed_code;
   } catch (e) {
      const message = `[${PLUGIN_NAME}] error during log filter transform for ${file_path_for_logging}: ${e instanceof Error ? e.message : String(e)}`;
      console.error(message, e instanceof Error ? e.stack : e);

      throw new Error(message, { cause: e });
   }
}