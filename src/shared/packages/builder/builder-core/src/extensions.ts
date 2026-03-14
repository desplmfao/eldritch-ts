'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/builder/builder-core/src/extensions.ts
 */

import { default as path } from 'node:path';
import { default as fs } from 'node:fs/promises';

import type { ICodegenMiddleware, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { IInjectionGenerator } from '@eldritch-engine/type-utils/tddi/generator';
import type { IBuilderMiddleware } from '@eldritch-engine/type-utils/builder/middleware';

export interface LoadedGuerreroExtensions {
   propgens: IPropertyCodegen[];
   middlewares: ICodegenMiddleware[];
}

export interface LoadedTDDIExtensions {
   generators: IInjectionGenerator[];
   import_map: Map<string, string>;
}

export interface LoadedBuilderMiddlewareExtensions {
   middlewares: IBuilderMiddleware[];
}

export const middleware_module_cache = new Map<string, LoadedGuerreroExtensions>();
export const tddi_generator_cache = new Map<string, LoadedTDDIExtensions>();
export const builder_middleware_cache = new Map<string, LoadedBuilderMiddlewareExtensions>();

interface ExtensionLoaderConfig<T> {
   config_key: string;
   log_label: string;
   cache: Map<string, T>;
   extract: (mod: any) => T;
   merge: (accumulator: T, source: T) => void;
}

async function load_extensions_recursive_generic<T>(
   pkg_json_content: any,
   package_paths_map: Map<string, string>,
   visited_packages: Set<string>,
   accumulator: T,
   config: ExtensionLoaderConfig<T>
): Promise<void> {
   const all_dependencies = {
      ...(pkg_json_content.dependencies || {}),
      ...(pkg_json_content.devDependencies || {}),
   };

   for (const dep_name of Object.keys(all_dependencies)) {
      if (visited_packages.has(dep_name)) {
         continue;
      }

      visited_packages.add(dep_name);

      const dep_path = package_paths_map.get(dep_name);

      if (dep_path) {
         try {
            const dep_pkg_json_path = path.join(dep_path, 'package.json');
            const dep_pkg_json_content = await fs.readFile(dep_pkg_json_path, 'utf-8');
            const dep_pkg_json = JSON.parse(dep_pkg_json_content);

            if (dep_pkg_json[config.config_key]) {
               if (config.cache.has(dep_name)) {
                  const cached = config.cache.get(dep_name)!;
                  config.merge(accumulator, cached);
               } else {
                  const entry_file = dep_pkg_json[config.config_key];
                  const absolute_entry_path = path.resolve(dep_path, entry_file);

                  console.log(`[builder] loading ${config.log_label} from '${dep_name}': ${entry_file}`);

                  const mod = await import(absolute_entry_path);
                  const dep_extensions = config.extract(mod);

                  config.merge(accumulator, dep_extensions);
                  config.cache.set(dep_name, dep_extensions);
               }
            }

            await load_extensions_recursive_generic(
               dep_pkg_json,
               package_paths_map,
               visited_packages,
               accumulator,
               config
            );
         } catch (e) {
            console.warn(`[builder] failed to process dependency '${dep_name}' during ${config.log_label} scan:`, e);
         }
      }
   }
}

export async function load_guerrero_extensions_recursive(
   pkg_json_content: object,
   package_paths_map: Map<string, string>,
   visited_packages: Set<string>,
   accumulator: LoadedGuerreroExtensions
): Promise<void> {
   return load_extensions_recursive_generic(
      pkg_json_content,
      package_paths_map,
      visited_packages,
      accumulator,
      {
         config_key: 'guerrero_middleware',
         log_label: 'guerrero middleware',
         cache: middleware_module_cache,
         extract: (mod) => {
            const ext: LoadedGuerreroExtensions = { propgens: [], middlewares: [] };

            if (
               mod.PROPGENS
               && Array.isArray(mod.PROPGENS)
            ) {
               ext.propgens.push(...mod.PROPGENS);
            }

            if (
               mod.MIDDLEWARE
               && Array.isArray(mod.MIDDLEWARE)
            ) {
               ext.middlewares.push(...mod.MIDDLEWARE);
            }

            return ext;
         },
         merge: (acc, src) => {
            acc.propgens.push(...src.propgens);
            acc.middlewares.push(...src.middlewares);
         }
      }
   );
}

export async function load_tddi_extensions_recursive(
   pkg_json_content: object,
   package_paths_map: Map<string, string>,
   visited_packages: Set<string>,
   accumulator: LoadedTDDIExtensions
): Promise<void> {
   return load_extensions_recursive_generic(
      pkg_json_content,
      package_paths_map,
      visited_packages,
      accumulator,
      {
         config_key: 'tddi_generators',
         log_label: 'tddi generators',
         cache: tddi_generator_cache,
         extract: (mod) => {
            const ext: LoadedTDDIExtensions = {
               generators: [],
               import_map: new Map()
            };

            if (
               mod.GENERATORS
               && Array.isArray(mod.GENERATORS)
            ) {
               ext.generators.push(...mod.GENERATORS);
            }

            if (mod.IMPORT_MAP instanceof Map) {
               for (const [k, v] of mod.IMPORT_MAP) {
                  ext.import_map.set(k, v);
               }
            }

            return ext;
         },
         merge: (acc, src) => {
            acc.generators.push(...src.generators);

            for (const [k, v] of src.import_map) {
               acc.import_map.set(k, v);
            }
         }
      }
   );
}

export async function load_builder_middleware_extensions_recursive(
   pkg_json_content: any,
   package_paths_map: Map<string, string>,
   visited_packages: Set<string>,
   accumulator: LoadedBuilderMiddlewareExtensions
): Promise<void> {
   return load_extensions_recursive_generic(
      pkg_json_content,
      package_paths_map,
      visited_packages,
      accumulator,
      {
         config_key: 'builder_middleware',
         log_label: 'builder middleware',
         cache: builder_middleware_cache,
         extract: (mod) => {
            const ext: LoadedBuilderMiddlewareExtensions = { middlewares: [] };

            if (
               mod.MIDDLEWARE
               && Array.isArray(mod.MIDDLEWARE)
            ) {
               ext.middlewares.push(...mod.MIDDLEWARE);
            }

            return ext;
         },
         merge: (acc, src) => {
            acc.middlewares.push(...src.middlewares);
         }
      }
   );
}