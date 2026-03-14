'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/builder/builder-core/src/index.ts
 */

import { default as fs } from 'node:fs/promises';
import { default as path } from 'node:path';

import { type BuildOptions, type Platform, type Plugin, build } from 'esbuild';

import { eldritch_builder_unplugin } from '@eldritch-engine/builder-core-unplugin/index';

import { ENV } from '@eldritch-engine/utils/env';

import { find_git_root, find_all_source_roots } from '@eldritch-engine/utils/misc';
import { find_workspace_packages, get_package_paths_map } from '@eldritch-engine/utils/workspace';

import {
   create_guerrero_strategy_instance,
   determine_guerrero_strategies,
   discover_file_dependencies,
   type GuerreroStrategy
} from '@self/build_orchestrator';

import {
   load_tddi_extensions_recursive,
   type LoadedTDDIExtensions,
   load_builder_middleware_extensions_recursive,
   type LoadedBuilderMiddlewareExtensions
} from '@self/extensions';

export const out_dir = 'dist';

export const base_config: BuildOptions = {
   bundle: true,
   treeShaking: true,
   color: true,
   metafile: true,
   logLevel: 'info',

   legalComments: 'none', // cluttered
   sourcemap: false,

   minify: false,
   minifySyntax: ENV.IS_PRODUCTION,
   minifyIdentifiers: ENV.IS_PRODUCTION,
   minifyWhitespace: ENV.IS_PRODUCTION,
   keepNames: !ENV.IS_PRODUCTION,

   charset: 'utf8',

   platform: ENV.RUNTIME_PLATFORM_SUPPORT as Platform,
   packages: 'bundle',

   external: [
      ...['bun', 'bun:*', 'node:*', 'esbuild'],
      '@swc/core',
   ],
};

export interface CreateBuildConfig extends BuildOptions {
   variables?: Record<string, boolean | string | number> | NodeJS.ProcessEnv;
}

export async function clean_output_directories(directories: string[]): Promise<void> {
   for (const dir of directories) {
      try {
         await fs.rm(dir, { recursive: true, force: true });
         await fs.mkdir(dir, { recursive: true });

         console.debug('cleaned directory:', dir);
      } catch (e) {
         if (e.code !== 'ENOENT') {
            try {
               await fs.access(dir);
            } catch (access_error) {
               if (access_error.code === 'ENOENT') {
                  await fs.mkdir(dir, { recursive: true });

                  console.debug('created directory:', dir);

                  continue;
               }
            }
         }

         if (e.code !== 'ENOENT') {
            console.error('failed to clean directory:', dir, e);
         } else {
            await fs.mkdir(dir, { recursive: true });

            console.debug('created directory after ENOENT on rm:', dir);
         }
      }
   }
}

export async function create_build_config(config: CreateBuildConfig): Promise<void> {
   const {
      variables,
      entryPoints,
      outfile,
      platform,
      format,
      outdir,
      ...esbuild_config
   } = config;

   try {
      const final_config: BuildOptions = {
         ...base_config,
         ...esbuild_config,
         platform: platform ?? base_config.platform,
         format: format ?? base_config.format,
         entryPoints: entryPoints ?? {
            'index': './src/index.ts'
         },
         outfile: outfile,
         outdir: outfile ? undefined : (outdir ?? `${out_dir}/${ENV.RUNTIME_PLATFORM_SUPPORT}/`),
         plugins: [
            ...(base_config.plugins || []),
            ...(esbuild_config.plugins || [])
         ],
         bundle: esbuild_config.bundle != null ? esbuild_config.bundle : true,
      };

      if (final_config.outfile) {
         delete final_config.outdir;
      } else if (final_config.outdir) {
         delete final_config.outfile;
      }

      console.debug('--- building with config ---');
      console.debug('entry points:', final_config.entryPoints);
      console.debug('outfile:', final_config.outfile);
      console.debug('outdir:', final_config.outdir);
      console.debug('platform:', final_config.platform);
      console.debug('format:', final_config.format);
      console.debug('bundle:', final_config.bundle);
      console.debug('--------------------------');

      await build(final_config);
   } catch (e) {
      console.error('build failed for:', entryPoints, '->', outfile ?? config.outdir, e);
   }
}

export async function resolve_all_packages(project_root: string): Promise<{
   package_paths_map: Map<string, string>;
   all_source_roots: string[];
}> {
   const all_source_roots = await find_all_source_roots(project_root);
   const all_workspace_packages_paths = await find_workspace_packages(project_root);
   const package_paths_map = await get_package_paths_map(project_root, all_workspace_packages_paths);

   if (ENV.VERBOSE_BUILDTIME) {
      console.debug(`[builder] resolved ${package_paths_map.size} packages from source roots:`, all_source_roots);
   }

   return {
      package_paths_map,
      all_source_roots
   };
}

export async function build_single(
   options?: Partial<BuildOptions>,
   plugins?: Plugin[],
): Promise<void> {
   const variables = {
      ...ENV,
      ...process.env
   };

   const package_root = process.cwd();
   const project_root = (await find_git_root(package_root)) || package_root;

   let pkg_json_content: any = {};
   try {
      pkg_json_content = JSON.parse(await fs.readFile(path.join(package_root, 'package.json'), 'utf-8'));
   } catch (e) { }

   const all_packages = await resolve_all_packages(project_root);

   const entry_points = Array.isArray(options?.entryPoints)
      ? options.entryPoints
      : Object.values(options?.entryPoints || { 'index': './src/index.ts' });

   const normalized_entry_points = entry_points.map(
      (entry) => {
         if (typeof entry === 'string') {
            return entry;
         }

         return entry.in;
      }
   );

   const files_to_analyze = await discover_file_dependencies(normalized_entry_points, all_packages.all_source_roots);
   const strategies = await determine_guerrero_strategies(pkg_json_content, all_packages.package_paths_map);

   let guerrero_strategy_instance;
   let strategy_to_use: GuerreroStrategy | undefined;

   if (strategies.length > 0) {
      strategy_to_use = strategies[0]!;

      if (strategies.length > 1) {
         console.warn(`[build] package '${pkg_json_content.name}' specifies multiple guerrero strategies. using the first one found ('${strategy_to_use}') for this build`);
      }

      guerrero_strategy_instance = await create_guerrero_strategy_instance(strategy_to_use, pkg_json_content, all_packages.package_paths_map, project_root);
   }

   const tddi_extensions: LoadedTDDIExtensions = { generators: [], import_map: new Map() };
   const builder_middleware_extensions: LoadedBuilderMiddlewareExtensions = { middlewares: [] };
   const visited = new Set<string>();

   if (pkg_json_content.name) {
      visited.add(pkg_json_content.name);
   }

   await load_tddi_extensions_recursive(
      pkg_json_content,
      all_packages.package_paths_map,
      visited,
      tddi_extensions
   );

   const visited_dist = new Set<string>();
   if (pkg_json_content.name) visited_dist.add(pkg_json_content.name);

   await load_builder_middleware_extensions_recursive(
      pkg_json_content,
      all_packages.package_paths_map,
      visited_dist,
      builder_middleware_extensions
   );

   if (tddi_extensions.generators.length > 0) {
      console.log(`[builder] applying ${tddi_extensions.generators.length} custom tddi generators`);
   }

   if (builder_middleware_extensions.middlewares.length > 0) {
      console.log(`[builder] applying ${builder_middleware_extensions.middlewares.length} builder middlewares`);
   }

   const internal_views_path = path.relative(project_root, path.join(package_root, 'src/__generated__/guerrero_internal.ts'));

   const build_target: CreateBuildConfig = {
      ...options,
      outdir: `${out_dir}/${ENV.RUNTIME_PLATFORM_SUPPORT}/`,
      format: 'esm',
      variables: Object.create({
         ...variables,
         GUERRERO_STRATEGY: strategy_to_use
      }),
      entryNames: options?.entryPoints ? undefined : `${ENV.RUNTIME_BUILD_TYPE === 'server' ? 'server' : 'client'}.min`,
      plugins: [
         eldritch_builder_unplugin.esbuild({
            ifdef_variables: {
               ...variables,
               GUERRERO_STRATEGY: strategy_to_use
            },
            logger_namespace_enable_injection: ENV.BUILDTIME_IS_LOGGER_NAMESPACE_ENABLED,
            logger_filter_enable: ENV.BUILDTIME_IS_LOGGER_FILTER_ENABLED,
            logger_filter_verbose: ENV.VERBOSE_BUILDTIME,
            ifdef_logger_rules: ENV.LOGGER_FILTERS,
            ifdef_logger_default_level: 'error',
            verbose: ENV.VERBOSE_BUILDTIME,
            tddi_enable: ENV.BUILDTIME_IS_TDDI_ENABLED,
            tddi_custom_generators: tddi_extensions.generators,
            tddi_import_map: tddi_extensions.import_map,
            builder_middlewares: builder_middleware_extensions.middlewares,
            guerrero_enable: ENV.BUILDTIME_IS_GUERRERO_ENABLED && !!guerrero_strategy_instance,
            guerrero_strategy: guerrero_strategy_instance,
            guerrero_internal_views_path: internal_views_path,
            analysis_scope_files: files_to_analyze,
            package_paths_map: all_packages.package_paths_map,
            all_source_roots: all_packages.all_source_roots
         }),
         ...(plugins ? plugins : [])
      ]
   };

   await clean_output_directories([`${out_dir}/`]);
   await create_build_config(build_target);
}