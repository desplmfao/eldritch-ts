'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/builder/builder-core/src/compile_tests.ts
 */

import { default as path } from 'node:path';
import { default as fs } from 'node:fs/promises';
import { default as crypto } from 'node:crypto';

import { build, type BuildOptions, type Plugin } from 'esbuild';

import type { ICodegenStrategy } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { IBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';
import type { IInjectionGenerator } from '@eldritch-engine/type-utils/tddi/generator';
import type { IBuilderMiddleware } from '@eldritch-engine/type-utils/builder/middleware';

import { eldritch_builder_unplugin, type TransformResult, type PluginSettings } from '@eldritch-engine/builder-core-unplugin/index';

import { generate_internal_views_source } from '@eldritch-engine/guerrero-core/builder/generator';
import { BuildTimeRegistry } from '@eldritch-engine/guerrero-core/builder/registry';

import { CodegenStrategyAOS } from '@eldritch-engine/guerrero-core-strategy-aos/codegen/factory';
import { CodegenStrategyNative } from '@eldritch-engine/guerrero-core-strategy-native-legacy/codegen/factory';

import { SchemaLayoutCalculator } from '@eldritch-engine/guerrero-core/layout/calculator';
import { TypeResolver } from '@eldritch-engine/guerrero-core/layout/resolver';

import { ENV } from '@eldritch-engine/utils/env';

import { find_package_root_and_name, find_source_files_recursive, find_git_root } from '@eldritch-engine/utils/misc';
import { find_workspace_packages } from '@eldritch-engine/utils/workspace';
import { get_runtime_args } from '@eldritch-engine/utils/std/cli';

import { base_config as project_base_build_config, resolve_all_packages } from '@self/index';

import {
   determine_guerrero_strategies,
   create_guerrero_strategy_instance,
   discover_file_dependencies
} from '@self/build_orchestrator';

import {
   load_tddi_extensions_recursive,
   type LoadedTDDIExtensions,
   load_builder_middleware_extensions_recursive,
   type LoadedBuilderMiddlewareExtensions
} from '@self/extensions';

const STRATEGY_PACKAGE_MAP: Record<string, string> = {
   'aos': '@eldritch-engine/guerrero-core-strategy-aos',
   'native': '@eldritch-engine/guerrero-core-strategy-native-legacy'
};

export const self_alias_resolver_plugin = (
   find_pkg: typeof find_package_root_and_name
): Plugin => ({
   name: 'eldritch-self-alias-resolver',
   setup(build) {
      const self_alias_regex = /^@self\/(.*)/;

      build.onResolve(
         { filter: self_alias_regex },
         async (args) => {
            if (!args.importer) {
               return;
            }

            const package_info = await find_pkg(path.dirname(args.importer));

            if (!package_info) {
               return {
                  errors: [
                     {
                        text: `could not find package.json root for importer: ${args.importer}`
                     }
                  ],
               };
            }

            const import_name = (args.path.match(self_alias_regex) ?? [])[1];

            if (!import_name) {
               return;
            }

            const resolved_path = path.resolve(
               package_info.package_root,
               'src',
               `${import_name}.ts`
            );

            return {
               path: resolved_path
            };
         }
      );
   },
});

export function parse_target_packages(): Set<string> | null {
   const args = get_runtime_args();
   const packages_string = args.get_string('c');

   if (!packages_string) {
      return null;
   }

   return new Set(packages_string.split(',').map(p => p.trim()));
}

export interface TestFile {
   path: string;
   action: 'compile' | 'copy';
}

export async function find_test_files(
   start_dir: string
): Promise<TestFile[]> {
   const entries = await fs.readdir(start_dir, { withFileTypes: true });
   const files: TestFile[] = [];

   for (const entry of entries) {
      const full_path = path.join(start_dir, entry.name);

      if (entry.isDirectory()) {
         if (
            entry.name === 'node_modules'
            || entry.name === 'dist'
            || entry.name === 'tests-dist'
            || entry.name.startsWith('.')
         ) {
            continue;
         }

         files.push(...await find_test_files(full_path));
      } else if (
         entry.isFile()
         && full_path.includes(path.sep + 'tests' + path.sep)
         && full_path.endsWith('.test.ts')
      ) {
         const content = await fs.readFile(full_path, 'utf-8');

         const content_without_header = content.replace(/\/\*![\s\S]*?\*\//, '');
         const pragma_regex = /^\s*\/\/\s*@eldritch-build-ignore/m;

         if (pragma_regex.test(content_without_header)) {
            console.info(`found ignore pragma, will copy: ${path.relative(process.cwd(), full_path)}`);

            files.push({
               path: full_path,
               action: 'copy'
            });
         } else {
            files.push({
               path: full_path,
               action: 'compile'
            });
         }
      }
   }

   return files;
}

export function get_output_paths_for_test_file(
   test_file_path: string,
   project_root: string,
   out_dir_suffix: string = ''
): {
   out_dir_path: string;
   out_file_base_js: string;
   out_file_base_ts: string;
   out_meta_file: string;
} {
   const tests_dir_token = path.join(path.sep, 'tests');
   const tests_dist_dir_token = path.join(path.sep, 'tests-dist');
   const tests_dir_index = test_file_path.lastIndexOf(tests_dir_token);

   if (tests_dir_index === -1) {
      throw new Error(`could not find a 'tests' directory in the path: ${test_file_path}`);
   }

   const package_part = test_file_path.substring(0, tests_dir_index);
   const path_within_tests = test_file_path.substring(tests_dir_index + tests_dir_token.length);

   const out_dir_root = path.join(package_part, tests_dist_dir_token);
   const out_dir_with_suffix = path.join(out_dir_root, out_dir_suffix);
   const out_dir_path = path.join(out_dir_with_suffix, path.dirname(path_within_tests));

   const out_file_base_ts = path.basename(test_file_path);
   const out_file_base_js = path.basename(test_file_path, '.test.ts') + '.test.js';
   const out_meta_file = out_file_base_js + '.meta.json';

   return {
      out_dir_path,
      out_file_base_js,
      out_file_base_ts,
      out_meta_file
   };
}

async function copy_test_file(
   test_file_path: string,
   project_root: string,
   out_dir_suffix: string = ''
): Promise<void> {
   const { out_dir_path, out_file_base_ts } = get_output_paths_for_test_file(
      test_file_path,
      project_root,
      out_dir_suffix
   );

   const out_file_full_path = path.join(out_dir_path, out_file_base_ts);
   const relative_test_file_path = path.relative(project_root, test_file_path);

   try {
      await fs.mkdir(out_dir_path, { recursive: true });
      await fs.copyFile(test_file_path, out_file_full_path);

      console.info(`copied test: ${relative_test_file_path} -> ${path.relative(project_root, out_file_full_path)}`);
   } catch (error) {
      console.error(`failed to copy test ${relative_test_file_path}:`, error);

      throw error;
   }
}

async function get_file_hash(filePath: string): Promise<string> {
   const content = await fs.readFile(filePath);

   return crypto.createHash('md5').update(content).digest('hex');
}

async function get_test_ignore_list(project_root: string): Promise<Set<string>> {
   const ignore_file = path.join(project_root, '.testignore');
   const ignore_set = new Set<string>();

   try {
      const content = await fs.readFile(ignore_file, 'utf-8');
      const lines = content.split('\n');

      for (const line of lines) {
         const trimmed = line.trim();

         if (
            trimmed
            && !trimmed.startsWith('#')
         ) {
            ignore_set.add(path.resolve(project_root, trimmed));
         }
      }
   } catch (e) {
      // ignore
   }

   return ignore_set;
}

export async function compile_single_file_for_test(
   test_file_path: string,
   out_file_full_path: string,
   project_root: string,
   base_esbuild_config: BuildOptions,
   guerrero_strategy: 'aos' | 'soa' | 'native',
   extra_analysis_files?: string[],
   shared_transform_cache?: Map<string, Promise<TransformResult | undefined>>,
   shared_build_registry?: IBuildTimeRegistry,
   analysis_mode: 'smart' | 'full' = 'smart',
   force_rebuild: boolean = false,
   unified_import_map?: ReadonlyMap<string, string>,
   guerrero_strategy_instance?: ICodegenStrategy,
   tddi_generators?: IInjectionGenerator[],
   tddi_import_map?: Map<string, string>,
   builder_middlewares?: IBuilderMiddleware[]
): Promise<{
   strategy?: ICodegenStrategy;
   registry?: IBuildTimeRegistry;
   skipped?: boolean;
}> {
   const meta_file_path = out_file_full_path + '.meta.json';
   let source_hash = '';

   try {
      source_hash = await get_file_hash(test_file_path);

      if (!force_rebuild) {
         try {
            await fs.access(out_file_full_path);

            const meta_content = await fs.readFile(meta_file_path, 'utf-8');
            const meta = JSON.parse(meta_content);

            if (meta.source_hash === source_hash) {
               return {
                  skipped: true
               };
            }
         } catch (e) {
            // ignore
         }
      }
   } catch (e) {
      // ignore
   }

   const package_info = await find_package_root_and_name(path.dirname(test_file_path));

   if (!package_info) {
      throw new Error(`could not find package.json for test: ${test_file_path}`);
   }

   let project_pkg_json = {};

   try {
      project_pkg_json = JSON.parse(await fs.readFile(path.join(project_root, 'package.json'), 'utf-8'));
   } catch (e) { }

   const all_packages = await resolve_all_packages(project_root);

   let files_to_analyze_set: Set<string>;
   let captured_registry: IBuildTimeRegistry | null = null;
   let build_mode: 'full' | 'read-only' = 'full';

   if (shared_build_registry) {
      captured_registry = shared_build_registry;
      files_to_analyze_set = new Set();
      build_mode = 'read-only';
   } else {
      if (analysis_mode === 'full') {
         const all_files = (await Promise.all(all_packages.all_source_roots.map(r => find_source_files_recursive(r, ['.ts', '.tsx'])))).flat();

         files_to_analyze_set = new Set(all_files);
      } else {
         const discovered_files = await discover_file_dependencies(
            [test_file_path],
            all_packages.all_source_roots
         );

         files_to_analyze_set = new Set([...discovered_files, ...(extra_analysis_files ?? [])]);

         const strategy_pkg_name = STRATEGY_PACKAGE_MAP[guerrero_strategy];

         if (strategy_pkg_name) {
            const strategy_path = all_packages.package_paths_map.get(strategy_pkg_name);

            if (strategy_path) {
               const strategy_files = await find_source_files_recursive(path.join(strategy_path, 'src'), ['.ts']);

               for (const f of strategy_files) {
                  files_to_analyze_set.add(f);
               }
            }
         }
      }

      captured_registry = new BuildTimeRegistry(project_root, all_packages.all_source_roots, all_packages.package_paths_map);
   }

   let strategy_to_use = guerrero_strategy_instance;

   if (!strategy_to_use) {
      const pkg_json_content = JSON.parse(await fs.readFile(path.join(package_info.package_root, 'package.json'), 'utf-8'));
      strategy_to_use = await create_guerrero_strategy_instance(guerrero_strategy, pkg_json_content, all_packages.package_paths_map, project_root);
   }

   if (
      strategy_to_use
      && unified_import_map
   ) {
      strategy_to_use.combined_import_map = unified_import_map;
   }

   if (!captured_registry.resolver) {
      const type_resolver = new TypeResolver(captured_registry, strategy_to_use);

      captured_registry.resolver = type_resolver;
      // @ts-expect-error
      captured_registry.calculator = new SchemaLayoutCalculator(captured_registry, type_resolver);
   } else if (strategy_to_use) {
      captured_registry.resolver.strategy = strategy_to_use;
   }

   if (strategy_to_use) {
      strategy_to_use.project_root_path = project_root;
      strategy_to_use.registry = captured_registry;
      strategy_to_use.resolver = captured_registry.resolver;
      // @ts-expect-error
      strategy_to_use.calculator = captured_registry.calculator;
   }

   const internal_views_path = path.relative(project_root, path.join(package_info.package_root, 'src/__generated__/guerrero_internal.ts'));
   strategy_to_use!.guerrero_internal_views_path = internal_views_path;

   const variables = {
      PLATFORM_SUPPORT: 'bun',
      TYPE: 'server',
      GUERRERO_STRATEGY: guerrero_strategy,
      ...(process.env || {}),
      ...ENV
   };

   const unplugin_options: PluginSettings = {
      ifdef_variables: variables,
      logger_namespace_enable_injection: ENV.BUILDTIME_IS_LOGGER_NAMESPACE_ENABLED,
      logger_filter_enable: ENV.BUILDTIME_IS_LOGGER_FILTER_ENABLED,
      logger_filter_verbose: ENV.VERBOSE_BUILDTIME,
      ifdef_logger_rules: ENV.LOGGER_FILTERS,
      ifdef_logger_default_level: 'error',
      verbose: ENV.VERBOSE_BUILDTIME,
      tddi_enable: ENV.BUILDTIME_IS_TDDI_ENABLED,
      tddi_custom_generators: tddi_generators,
      tddi_import_map: tddi_import_map,
      builder_middlewares: builder_middlewares,
      guerrero_enable: ENV.BUILDTIME_IS_GUERRERO_ENABLED
         && !!strategy_to_use,
      guerrero_strategy: strategy_to_use,
      guerrero_internal_views_path: internal_views_path,
      guerrero_build_mode: build_mode,
      analysis_scope_files: shared_build_registry
         ? undefined
         : [...files_to_analyze_set],
      on_analysis_complete: (registry) => {
         if (!shared_build_registry) {
            captured_registry = registry as BuildTimeRegistry;
         }
      },
      shared_transform_cache: shared_transform_cache,
      shared_build_registry: shared_build_registry,
      package_paths_map: all_packages.package_paths_map,
      all_source_roots: all_packages.all_source_roots
   };

   const current_build_options: BuildOptions = {
      ...base_esbuild_config,
      entryPoints: [test_file_path],
      outfile: out_file_full_path,
      bundle: true,
      platform: 'node',
      format: 'esm',
      sourcemap: 'linked',
      tsconfig: path.join(package_info.package_root, 'tsconfig.json'),
      loader: {
         '.wasm': 'binary',
      },
      external: [
         ...(base_esbuild_config.external || []),
         '@swc/core'
      ],
      plugins: [
         self_alias_resolver_plugin(find_package_root_and_name),
         eldritch_builder_unplugin.esbuild(unplugin_options),
         ...(base_esbuild_config.plugins || [])
      ].filter(Boolean),
   };

   await build(current_build_options);

   await fs.writeFile(meta_file_path, JSON.stringify({ source_hash }), 'utf-8');

   return {
      strategy: strategy_to_use,
      registry: captured_registry,
   };
}

export async function compile_test_file(
   test_file_path: string,
   project_root: string,
   base_esbuild_config: BuildOptions,
   guerrero_strategy: 'aos' | 'soa' | 'native',
   out_dir_suffix: string = '',
   shared_transform_cache?: Map<string, Promise<TransformResult | undefined>>,
   shared_build_registry?: IBuildTimeRegistry,
   force_rebuild: boolean = false,
   unified_import_map?: ReadonlyMap<string, string>,
   guerrero_strategy_instance?: ICodegenStrategy,
   tddi_generators?: IInjectionGenerator[],
   tddi_import_map?: Map<string, string>,
   builder_middlewares?: IBuilderMiddleware[]
) {
   const relative_test_file_path = path.relative(project_root, test_file_path);

   const { out_dir_path, out_file_base_js } = get_output_paths_for_test_file(
      test_file_path,
      project_root,
      out_dir_suffix
   );

   const out_file_full_path = path.join(out_dir_path, out_file_base_js);

   try {
      await fs.mkdir(out_dir_path, { recursive: true });

      const result = await compile_single_file_for_test(
         test_file_path,
         out_file_full_path,
         project_root,
         base_esbuild_config,
         guerrero_strategy,
         undefined,
         shared_transform_cache,
         shared_build_registry,
         'smart',
         force_rebuild,
         unified_import_map,
         guerrero_strategy_instance,
         tddi_generators,
         tddi_import_map,
         builder_middlewares
      );

      if (result.skipped) {
         console.info(`[cached] ${relative_test_file_path}`);
      } else {
         console.info(`compiled test (${guerrero_strategy ?? 'none'}): ${relative_test_file_path} -> ${path.relative(project_root, out_file_full_path)}`);
      }
   } catch (error) {
      console.error(`failed to compile test ${relative_test_file_path} with strategy '${guerrero_strategy ?? 'none'}':`, error);

      throw error;
   }
}

export interface CompileAllTestsOptions {
   force?: boolean;
   include_ignored?: boolean;
   specific_file?: string;
}

export async function compile_all_tests(options?: CompileAllTestsOptions) {
   const project_root = (await find_git_root(process.cwd())) || process.cwd();
   const target_packages_names = parse_target_packages();
   const force_rebuild = options?.force ?? false;
   const include_ignored = options?.include_ignored ?? false;

   const ignored_paths = include_ignored
      ? new Set<string>()
      : await get_test_ignore_list(project_root);

   if (force_rebuild) {
      console.info('[compile_tests] forced rebuild enabled');
   }

   let pkg_json = {};

   try {
      const pkg_json_path = path.join(project_root, 'package.json');

      pkg_json = JSON.parse(await fs.readFile(pkg_json_path, 'utf-8'));
   } catch (e) { }

   const all_packages = await resolve_all_packages(project_root);

   const packages_with_tests: {
      name: string;
      path: string;
      pkg_json: any;
   }[] = [];

   const local_workspace_packages = await find_workspace_packages(project_root, 'src');

   for (const pkg_path of local_workspace_packages) {
      try {
         const tests_dir = path.join(project_root, pkg_path, 'tests');
         const pkg_json_path = path.join(project_root, pkg_path, 'package.json');

         await fs.access(tests_dir);

         const pkg_json = JSON.parse(await fs.readFile(pkg_json_path, 'utf-8'));

         packages_with_tests.push({
            name: pkg_json.name,
            path: pkg_path,
            pkg_json: pkg_json,
         });
      } catch (e) {
         // ignore
      }
   }

   let packages_to_process = packages_with_tests;

   if (target_packages_names) {
      console.info(`filtering tests for specified packages: ${[...target_packages_names].join(', ')}`);

      packages_to_process = packages_with_tests.filter((p) => target_packages_names.has(p.name));
   }

   if (ignored_paths.size > 0) {
      const original_count = packages_to_process.length;

      packages_to_process = packages_to_process
         .filter((p) => {
            const absolute_pkg_path = path.resolve(project_root, p.path);

            return !Array.from(ignored_paths).some(ignored => absolute_pkg_path.startsWith(ignored));
         });

      const ignored_count = original_count - packages_to_process.length;
      if (ignored_count > 0) {
         console.info(`ignored ${ignored_count} packages based on .testignore`);
      }
   }

   if (force_rebuild) {
      const package_roots_to_clean = new Set(packages_to_process.map((p) => path.join(project_root, p.path)));

      await Promise.all([...package_roots_to_clean].map((root) => clean_tests_dist(root)));
   }

   if (packages_to_process.length === 0) {
      console.info('no test files found for the specified packages or in the project');

      return;
   }

   console.info(`found ${packages_to_process.length} packages with tests to compile`);

   for (const pkg of packages_to_process) {
      let test_files = await find_test_files(path.join(project_root, pkg.path));

      if (options?.specific_file) {
         const abs_target = path.resolve(options.specific_file);

         test_files = test_files
            .filter((tf) => path.resolve(tf.path) === abs_target);
      }

      if (test_files.length === 0) {
         continue;
      }

      console.info(`\n--- processing package: ${pkg.name} ---\n`);

      const strategies_to_run = await determine_guerrero_strategies(pkg.pkg_json, all_packages.package_paths_map);

      console.info(`detected guerrero strategies: [${strategies_to_run.map(s => s ?? 'none').join(', ')}]`);

      const tddi_extensions: LoadedTDDIExtensions = { generators: [], import_map: new Map() };
      const builder_middleware_extensions: LoadedBuilderMiddlewareExtensions = { middlewares: [] };

      const visited = new Set<string>();

      if (pkg.pkg_json.name) {
         visited.add(pkg.pkg_json.name);
      }

      await load_tddi_extensions_recursive(
         pkg.pkg_json,
         all_packages.package_paths_map,
         visited,
         tddi_extensions
      );

      const visited_dist = new Set<string>();

      if (pkg.pkg_json.name) {
         visited_dist.add(pkg.pkg_json.name);
      }

      await load_builder_middleware_extensions_recursive(
         pkg.pkg_json,
         all_packages.package_paths_map,
         visited_dist,
         builder_middleware_extensions
      );

      if (tddi_extensions.generators.length > 0) {
         console.info(`[compile_tests] applying ${tddi_extensions.generators.length} custom tddi generators`);
      }

      if (builder_middleware_extensions.middlewares.length > 0) {
         console.info(`[compile_tests] applying ${builder_middleware_extensions.middlewares.length} builder middlewares`);
      }

      const package_source_root = path.join(project_root, pkg.path, 'src');
      const registry = new BuildTimeRegistry(project_root, [package_source_root, ...all_packages.all_source_roots], all_packages.package_paths_map);

      const files_to_analyze = new Set<string>();

      const compile_tasks = test_files.filter(tf => tf.action === 'compile');
      const all_entry_points = compile_tasks.map(t => t.path);
      const src_files = await find_source_files_recursive(package_source_root, ['.ts']);

      for (const f of src_files) {
         files_to_analyze.add(f);
      }

      const test_deps = await discover_file_dependencies(all_entry_points, all_packages.all_source_roots);

      for (const f of test_deps) {
         files_to_analyze.add(f);
      }

      for (const strat of strategies_to_run) {
         const strat_pkg_name = STRATEGY_PACKAGE_MAP[strat];

         if (strat_pkg_name) {
            const strat_path = all_packages.package_paths_map.get(strat_pkg_name);

            if (strat_path) {
               const strategy_files = await find_source_files_recursive(path.join(strat_path, 'src'), ['.ts']);

               for (const f of strategy_files) {
                  files_to_analyze.add(f);
               }
            }
         }
      }

      const internal_views_path = path.relative(project_root, path.join(project_root, pkg.path, 'src/__generated__/guerrero_internal.ts'));

      console.info(`analyzing ${files_to_analyze.size} files for package ${pkg.name}...`);

      await registry.analyze_project({
         verbose: false,
         guerrero_internal_views_path: internal_views_path,
         files_to_analyze: [...files_to_analyze],
         builder_middlewares: builder_middleware_extensions.middlewares
      });

      const unified_import_map = new Map<string, string>();

      const dummy_strategies: ICodegenStrategy[] = [];

      if (strategies_to_run.includes('aos')) {
         dummy_strategies.push(new CodegenStrategyAOS());
      }

      if (strategies_to_run.includes('native')) {
         dummy_strategies.push(new CodegenStrategyNative());
      }

      for (const strat of dummy_strategies) {
         strat.registry = registry;
         const map = strat.get_import_map();

         for (const [k, v] of map) {
            unified_import_map.set(k, v);
         }
      }

      for (const strategy_name of strategies_to_run) {
         if (strategy_name === 'soa') {
            continue;
         }

         console.info(`\n[${strategy_name}] starting pre-generation phase...`);

         const generator_strategy = await create_guerrero_strategy_instance(strategy_name, pkg.pkg_json, all_packages.package_paths_map, project_root);

         if (!generator_strategy) {
            continue;
         }

         registry.reset_generated_state();

         generator_strategy.project_root_path = project_root;
         generator_strategy.registry = registry;
         generator_strategy.combined_import_map = unified_import_map;
         generator_strategy.guerrero_internal_views_path = internal_views_path;

         const resolver = new TypeResolver(registry, generator_strategy);
         registry.resolver = resolver;
         generator_strategy.resolver = resolver;
         registry.calculator = new SchemaLayoutCalculator(registry, resolver);

         await registry.ensure_all_layouts_calculated();

         const visited_types = new Set<string>();

         const traverse_and_generate = (type_str: string, options?: { use_deep_equality?: boolean; }) => {
            const key = type_str + (options?.use_deep_equality ? '_deep' : '');

            if (visited_types.has(key)) {
               return;
            }

            visited_types.add(key);

            try {
               generator_strategy!.get_or_generate_view_and_schema_for_type(type_str, undefined, options);
            } catch (e) {
               // ignore
            }
         };

         for (const file_meta of registry.metadata.values()) {
            for (const meta of file_meta.values()) {
               if (meta.is_reflectable) {
                  generator_strategy.current_file_path = meta.file_path;
                  generator_strategy.current_file_origin = meta.origin;

                  for (const prop of meta.properties) {
                     traverse_and_generate(prop.type);
                     traverse_and_generate(prop.type, { use_deep_equality: true });
                  }

                  if (meta.alias_for) {
                     traverse_and_generate(meta.alias_for);
                  }
               }
            }
         }

         generator_strategy.current_file_path = undefined;
         generator_strategy.current_file_origin = undefined;

         await generate_internal_views_source(registry, generator_strategy, project_root, internal_views_path);

         console.info(`[${strategy_name}] internal views generated. starting build...`);

         const compilation_tasks = test_files
            .map((tf) => ({
               file: tf.path,
               action: tf.action,
               strategy: strategy_name,
               suffix: strategy_name
            }));

         const shared_transform_cache = new Map<string, Promise<TransformResult | undefined>>();
         const failed_files: any[] = [];

         const process_task = async (task: typeof compilation_tasks[0]) => {
            if (task.action === 'copy') {
               return copy_test_file(task.file, project_root, task.suffix);
            } else {
               return compile_test_file(
                  task.file,
                  project_root,
                  project_base_build_config,
                  task.strategy,
                  task.suffix,
                  shared_transform_cache,
                  registry,
                  force_rebuild,
                  unified_import_map,
                  generator_strategy,
                  tddi_extensions.generators,
                  tddi_extensions.import_map,
                  builder_middleware_extensions.middlewares
               );
            }
         };

         const batch_results = await Promise.allSettled(compilation_tasks.map(process_task));

         for (const [index, result] of batch_results.entries()) {
            if (result.status === 'rejected') {
               const task = compilation_tasks[index]!;

               failed_files.push({
                  file: task.file,
                  strategy: task.strategy,
                  action: task.action,
                  error: result.reason
               });
            }
         }

         if (failed_files.length > 0) {
            console.error(`\n--- compilation failed for package ${pkg.name} (${strategy_name}) ---`);

            for (const failure of failed_files) {
               console.error(`  - ${path.relative(project_root, failure.file)}: ${failure.error.message}`);
            }

            process.exit(1);
         }
      }
   }

   console.info('\n--- compilation summary: all targeted tests processed successfully ---');
}

export async function clean_tests_dist(start_dir: string) {
   const entries = await fs.readdir(start_dir, { withFileTypes: true });

   for (const entry of entries) {
      const full_path = path.join(start_dir, entry.name);

      if (entry.isDirectory()) {
         if (
            entry.name === 'tests-dist'
            || entry.name === 'bench-dist'
         ) {
            console.info(`cleaning: ${path.relative(process.cwd(), full_path)}`);

            await fs.rm(full_path, { recursive: true, force: true });
         } else if (
            entry.name !== 'node_modules'
            && entry.name !== 'dist'
            && !entry.name.startsWith('.')
         ) {
            await clean_tests_dist(full_path);
         }
      }
   }
}