'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/builder/generator.ts
 */

import { default as path } from 'node:path';
import { default as fs } from 'node:fs/promises';

import * as swc from '@swc/core/index';

import type { IBuildTimeRegistry, TypeIdentifier } from '@eldritch-engine/type-utils/builder/registry';
import type { ICodegenStrategy } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { normalize_path } from '@eldritch-engine/utils/misc';
import { apply_code_transformations_fast } from '@eldritch-engine/utils/std/string';
import { ENV } from '@eldritch-engine/utils/env';

import { IndexAccessorRewriter } from '@self/builder/visitors/optimizations/index_accessor_rewriter';
import { SWC_PARSER_OPTIONS } from '@self/builder/utils';

export async function apply_index_accessor_transform(
   code: string,
   //
   registry: IBuildTimeRegistry,
   resolver: ITypeResolver,
   //
   file_path: string,
   verbose: boolean = false,
   strict: boolean = true
): Promise<string> {
   const rewriter = new IndexAccessorRewriter(
      registry,
      resolver,
      file_path,
      code,
      new TextEncoder().encode(code),
      strict
   );

   try {
      const ast = await swc.parse(code, SWC_PARSER_OPTIONS);

      rewriter.visitModule(ast);

      if (rewriter.transformations.length > 0) {
         if (verbose) {
            console.debug(`optimized ${rewriter.transformations.length} index accessors in ${file_path}`);
         }

         // console.info(file_path);

         return apply_code_transformations_fast(code, rewriter.transformations);
      }
   } catch (e) {
      console.warn(`could not optimize accessors in file ${file_path}: ${e.message}`);
   }

   return code;
}

export async function generate_internal_views_source(
   registry: IBuildTimeRegistry,
   strategy: ICodegenStrategy,
   //
   project_root: string,
   internal_views_path: string
): Promise<void> {
   const all_shared_code_blocks: string[] = [];
   const collected_imports = new Map<string, TypeIdentifier>();

   const add_import = (id: TypeIdentifier) => {
      const key = `${id.file_path}::${id.name}`;

      if (!collected_imports.has(key)) {
         collected_imports.set(key, id);
      }
   };

   const guerrero_file_path = normalize_path(path.join(project_root, internal_views_path));
   strategy.transformation_context_path = guerrero_file_path;

   for (const { code, imports } of registry.generated_internal_views.values()) {
      all_shared_code_blocks.push(code);

      for (const imp of imports) {
         // amazing
         if (imp.file_path.endsWith('/markers.ts')) {
            continue;
         }

         add_import(imp);
      }
   }

   for (const bucket of registry.distributed_enums.values()) {
      const sorted_members = Array.from(bucket.members).sort();

      const enum_body = sorted_members
         .map((member, index) => `\
   ${member} = ${index}\
`)
         .join(',\n');

      const code = `\
export enum ${bucket.name} {
${enum_body}
}`;

      all_shared_code_blocks.push(code);
   }

   if (strategy.generates_abstract_registries ?? true) {
      for (const [file_path, file_abstracts] of registry.abstract_implementations) {
         strategy.current_file_path = file_path;

         for (const [abstract_base_name, concrete_identifiers] of file_abstracts) {
            const elements = [];

            for (const concrete_id of concrete_identifiers) {
               add_import(concrete_id);

               const alias = strategy.get_alias_for_user_type(concrete_id.name, concrete_id.file_path);

               const reference = alias
                  ?? concrete_id.name;

               elements.push(`() => ${reference}`);
            }

            const registry_name = strategy.get_abstract_registry_var_name(abstract_base_name);

            const registry_code = `\
export function get_${registry_name}() {
   return [
      null,
      ${elements.join(',\n      ')}
   ];
}`;
            all_shared_code_blocks.push(registry_code);
         }
      }

      strategy.current_file_path = undefined;
   }

   const strategy_import_map = strategy.get_import_map();
   const grouped_imports = new Map<string, Set<string>>();

   strategy.current_file_path = guerrero_file_path;

   const IDENTIFIER_REGEX = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/;

   for (const id of collected_imports.values()) {
      if (!IDENTIFIER_REGEX.test(id.name)) {
         continue;
      }

      const mapped_path = strategy_import_map.get(id.name);

      if (mapped_path) {
         let pkg_path = registry.resolve_import_path_to_absolute(mapped_path);

         if (pkg_path !== mapped_path) {
            if (!path.extname(pkg_path)) {
               pkg_path += '.ts';
            }
         }

         if (!grouped_imports.has(pkg_path)) {
            grouped_imports.set(pkg_path, new Set());
         }

         grouped_imports.get(pkg_path)!.add(id.name);

         continue;
      }

      if (!id.file_path) {
         continue;
      }

      const normalized_guerrero_path = guerrero_file_path.split(path.sep).join('/');
      const normalized_target_path = id.file_path.split(path.sep).join('/');

      if (normalized_guerrero_path === normalized_target_path) {
         continue;
      }

      let relative_path = path.relative(path.dirname(normalized_guerrero_path), normalized_target_path)
         .split(path.sep).join('/')
         .replace(/\.[jt]sx?$/, '');

      if (
         !relative_path.startsWith('.')
         && !path.isAbsolute(relative_path)
      ) {
         relative_path = `./${relative_path}`;
      }

      if (!grouped_imports.has(relative_path)) {
         grouped_imports.set(relative_path, new Set());
      }

      const metadata = registry.get_class_metadata(id.name, id.file_path);

      if (metadata) {
         const alias = strategy.get_alias_for_user_type(metadata.class_name, metadata.file_path);

         if (
            alias
            && alias !== metadata.class_name
         ) {
            grouped_imports.get(relative_path)!.add(`${metadata.class_name} as ${alias}`);
         } else {
            grouped_imports.get(relative_path)!.add(metadata.class_name);
         }
      } else {
         grouped_imports.get(relative_path)!.add(id.name);
      }
   }

   strategy.current_file_path = undefined;
   strategy.transformation_context_path = undefined;

   let import_statements = '';

   for (const [pkg, names] of grouped_imports.entries()) {
      import_statements += `import { ${[...names].sort().join(', ')} } from '${pkg}';\n`;
   }

   let final_shared_code = `\
// this is automatically generated - do not edit manually
${import_statements}

${all_shared_code_blocks.join('\n\n')}\n`;

   final_shared_code = await apply_index_accessor_transform(
      final_shared_code,
      registry,
      strategy.resolver,
      internal_views_path,
      ENV.VERBOSE_BUILDTIME
   );

   const write_path = path.join(project_root, internal_views_path);

   await fs.mkdir(path.dirname(write_path), { recursive: true });
   await fs.writeFile(write_path, final_shared_code, 'utf-8');
}