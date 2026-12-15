import { default as path } from 'node:path';

import * as swc from '@swc/core/index';

import { apply_code_transformations_fast } from '@eldritch-engine/utils/std/string';
import { correct_transformations } from '@eldritch-engine/utils/safe_replace';

import { NamespaceVisitor } from '@self/visitor';
import { NAMESPACE_PLACEHOLDER, PLUGIN_NAME } from '@self/constants';
import type { PackageInfo } from '@self/types';

export interface NamespaceTransformOptions {
   /** swc parsing options */
   parser_options: swc.ParseOptions;
   /** enable verbose logging */
   verbose?: boolean;
}

export const PLACEHOLDER_BYTES = new TextEncoder().encode(NAMESPACE_PLACEHOLDER);

/**
 * applies the namespace injection transformation using swc to analyze and then performing direct string manipulation
 *
 * @param code - the input source code string
 * @param options - configuration options for the transformation
 *
 * @returns the transformed code string
 */
export async function apply_namespace_transform(
   code: string,
   package_info: PackageInfo,
   absolute_file_path: string,
   use_readable_namespace: boolean,
   options: NamespaceTransformOptions
): Promise<string> {
   const { verbose = false } = options;
   const file_path_for_logging = `${package_info.name}/${path.relative(package_info.root_path, absolute_file_path).split(path.sep).join('/')}`;

   if (verbose) {
      console.debug(`[${PLUGIN_NAME}] applying namespace transform to: ${file_path_for_logging}`);
   }

   try {
      const ast: swc.Module = await swc.parse(code, options.parser_options);

      const relative_path_in_package_posix = path.relative(package_info.root_path, absolute_file_path)
         .split(path.sep).join('/')
         .replace(/\.[jt]sx?$/, '');

      const namespace_visitor = new NamespaceVisitor(
         package_info,
         relative_path_in_package_posix,
         use_readable_namespace
      );

      namespace_visitor.visitModule(ast);

      const raw_transformations = namespace_visitor.transformations;

      if (raw_transformations.length === 0) {
         if (verbose) {
            console.debug(`[${PLUGIN_NAME}] no namespace placeholders found in ${file_path_for_logging}`);
         }

         return code;
      }

      const code_bytes = new TextEncoder().encode(code);

      const corrected_transformations = correct_transformations(
         PLACEHOLDER_BYTES,
         code_bytes,
         raw_transformations,
         !!verbose,
         file_path_for_logging
      );

      const transformed_code = apply_code_transformations_fast(code, corrected_transformations);

      if (verbose) {
         console.debug(`[${PLUGIN_NAME}] namespace transform applied successfully to ${file_path_for_logging}`);
      }

      return transformed_code;
   } catch (e) {
      const message = `[${PLUGIN_NAME}] swc error during namespace transform for ${absolute_file_path}`;

      console.error(message, e);
      throw new Error(message, { cause: e });
   }
}