'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/builder/builder-core/src/build_orchestrator.ts
 */

import { $ } from 'bun';

import { default as path } from 'node:path';
import { default as fs } from 'node:fs/promises';
import { watch as fs_watch, type FSWatcher } from 'node:fs';

import * as swc from '@swc/core/index';

import type { ICodegenStrategy } from '@eldritch-engine/type-utils/guerrero/codegen';

import { CodegenStrategyAOS } from '@eldritch-engine/guerrero-core-strategy-aos/codegen/factory';
import { CodegenStrategyNative } from '@eldritch-engine/guerrero-core-strategy-native-legacy/codegen/factory';

import { ImportVisitor } from '@eldritch-engine/guerrero-core/builder/visitors/import_visitor';

import { map_dist_to_src } from '@eldritch-engine/builder-core-tddi/utils';

import { format_content_stack } from '@eldritch-engine/builder-core-ifdef/formatter';
import { parse_ifdef_filter_rules } from '@eldritch-engine/builder-core-ifdef/rules';

import {
   find_workspace_packages,
   get_workspace_dependency_graph,
   populate_package_path_to_name_map,
   PACKAGE_PATH_TO_NAME
} from '@eldritch-engine/utils/workspace';

import { ENV } from '@eldritch-engine/utils/env';

import {
   load_guerrero_extensions_recursive,
   type LoadedGuerreroExtensions
} from '@self/extensions';

export async function create_guerrero_strategy_instance(
   strategy_name: GuerreroStrategy,
   pkg_json_content: any,
   package_paths_map: Map<string, string>,
   project_root: string
): Promise<ICodegenStrategy> {
   const extensions: LoadedGuerreroExtensions = {
      propgens: [],
      middlewares: []
   };

   const visited = new Set<string>();

   if (pkg_json_content.name) {
      visited.add(pkg_json_content.name);
   }

   await load_guerrero_extensions_recursive(
      pkg_json_content,
      package_paths_map,
      visited,
      extensions
   );

   if (
      extensions.propgens.length > 0
      || extensions.middlewares.length > 0
   ) {
      console.log(`[builder] applying ${extensions.propgens.length} custom propgens and ${extensions.middlewares.length} middlewares (recursive scan)`);
   }

   switch (strategy_name) {
      case 'aos': {
         return new CodegenStrategyAOS(extensions.propgens, extensions.middlewares);
      }

      case 'soa': {
         throw new Error(`guerrero strategy 'soa' is not yet implemented`);
      }

      case 'native': {
         return new CodegenStrategyNative(extensions.propgens, extensions.middlewares);
      }

      default: {
         throw new Error(`unknown guerrero strategy: ${strategy_name}`);
      }
   }
}

export function resolve_path_for_string_replacement(
   source_path: string,
   current_file_path: string,
   package_root_path: string
): string {
   const import_subpath = source_path.replace(/^@self\//, '');

   const current_file_dest_path = current_file_path.replace(
      path.join(package_root_path, 'src'),
      path.join(package_root_path, 'dist')
   );

   const target_file_dest_path = path.resolve(
      package_root_path,
      'dist',
      import_subpath
   );

   let relative_path = path.relative(
      path.dirname(current_file_dest_path),
      target_file_dest_path
   );

   if (!relative_path.startsWith('.')) {
      relative_path = `./${relative_path}`;
   }

   return relative_path;
}

async function directory_contains_files(
   dir: string
): Promise<boolean> {
   try {
      const entries = await fs.readdir(dir, { withFileTypes: true });

      for (const entry of entries) {
         const full_path = path.join(dir, entry.name);

         if (entry.isFile()) {
            return true;
         }

         if (entry.isDirectory()) {
            if (await directory_contains_files(full_path)) {
               return true;
            }
         }
      }

      return false;
   } catch (e: any) {
      if (e.code === 'ENOENT') {
         return false;
      }

      throw e;
   }
}

export async function execute_package_build_commands(
   package_relative_path: string,
   project_root_path: string,
   log_prefix: string = ''
): Promise<void> {
   const full_package_path = path.resolve(project_root_path, package_relative_path);
   const package_name_from_path = path.basename(package_relative_path);
   const custom_build_script_path = path.join(full_package_path, 'build.ts');

   // check for placeholder packages
   const src_dir = path.join(full_package_path, 'src');

   try {
      const src_entries = await fs.readdir(src_dir, { withFileTypes: true });
      const user_entries = src_entries.filter(e => e.name !== '__generated__');

      if (user_entries.length === 0) {
         console.info(`[${log_prefix}${package_name_from_path}] skipping build: 'src' directory is empty or only contains '__generated__'`);

         return;
      }

      const has_files = await directory_contains_files(src_dir);

      if (!has_files) {
         console.info(`[${log_prefix}${package_name_from_path}] skipping build: 'src' directory contains no files`);

         return;
      }
   } catch (e: any) {
      if (e.code === 'ENOENT') {
         console.info(`[${log_prefix}${package_name_from_path}] skipping build: 'src' directory not found`);

         return;
      }

      throw e;
   }

   console.info(`\n--- ${log_prefix}building package: ${package_name_from_path} ---`);

   try {
      let pkg_json: any = {};

      try {
         const pkg_json_content = await fs.readFile(path.join(full_package_path, 'package.json'), 'utf-8');
         pkg_json = JSON.parse(pkg_json_content);
      } catch (e) {
         // ignore
      }

      const ifdef_rules = parse_ifdef_filter_rules(ENV.IFDEF_FILTERS);

      const ifdef_settings = {
         package_name: pkg_json.name,
         ifdef_rules: ifdef_rules,
         variables: {
            ...ENV,
            ...process.env
         },
         verbose: ENV.VERBOSE_BUILDTIME
      };

      const warn_fn = (msg: string) => console.warn(`[build:ifdef] ${msg}`);

      const custom_build_script_exists = await Bun.file(custom_build_script_path).exists();

      if (custom_build_script_exists) {
         console.info(`[${log_prefix}${package_name_from_path}] found 'build.ts', running custom build script...`);

         const original_cwd = process.cwd();

         try {
            process.chdir(full_package_path);

            await $`bun build.ts`;
         } finally {
            process.chdir(original_cwd);
         }
      } else {
         const dist_dir = path.join(full_package_path, 'dist');

         await fs.rm(dist_dir, { recursive: true, force: true });
         await fs.mkdir(dist_dir, { recursive: true });

         const glob = new Bun.Glob('**/*');

         for await (const file of glob.scan({
            cwd: src_dir,
            absolute: true
         })) {
            const relative_path = path.relative(src_dir, file);
            const dest_path = path.join(dist_dir, relative_path);

            await fs.mkdir(path.dirname(dest_path), { recursive: true });

            if (file.endsWith('.ts')) {
               let content = await Bun.file(file).text();

               content = format_content_stack(content, file, ifdef_settings, warn_fn);

               const static_import_export_regex = /(from\s+)(['"])@self\/([^'"]+)\2/g;

               content = content.replace(
                  static_import_export_regex,
                  (
                     match,
                     prefix,
                     quote,
                     module_path
                  ) => {
                     const source_path = `@self/${module_path}`;
                     const new_relative_path = resolve_path_for_string_replacement(source_path, file, full_package_path);

                     return `${prefix}${quote}${new_relative_path}${quote}`;
                  }
               );

               const dynamic_import_regex = /(import\(\s*)(['"])@self\/([^'"]+)\2/g;

               content = content.replace(
                  dynamic_import_regex,
                  (
                     match,
                     prefix,
                     quote,
                     module_path
                  ) => {
                     const source_path = `@self/${module_path}`;
                     const new_relative_path = resolve_path_for_string_replacement(source_path, file, full_package_path);

                     return `${prefix}${quote}${new_relative_path}${quote}`;
                  }
               );

               await Bun.write(dest_path, content);
            } else {
               await Bun.write(dest_path, Bun.file(file));
            }
         }
      }

      console.info(`[${log_prefix}${package_name_from_path}] build successful`);
   } catch (e) {
      console.error(`\n!!!!!!!! ${log_prefix}ERROR: build failed for package: ${package_name_from_path} !!!!!!!!`);

      throw e;
   }
}

export const DEBOUNCE_DELAY_MS = 15;

export interface RunOrderedBuildsOptions {
   watch?: boolean;
   orchestrator_name?: string;
   skip_initial_build_on_watch?: boolean;
}

export type GuerreroStrategy = 'aos' | 'soa' | 'native';

export async function determine_guerrero_strategies(
   pkg_json_content: any,
   package_paths_map: Map<string, string>
): Promise<GuerreroStrategy[]> {
   const strategies = pkg_json_content.guerrero_strategies;

   if (strategies === 'all') {
      return ['aos', 'soa', 'native'];
   }

   if (Array.isArray(strategies)) {
      return strategies as GuerreroStrategy[];
   }

   if (typeof strategies === 'string') {
      return [strategies as GuerreroStrategy];
   }

   const all_deps = {
      ...(pkg_json_content.dependencies || {}),
      ...(pkg_json_content.devDependencies || {}),
   };

   for (const dep_name of Object.keys(all_deps)) {
      if (
         dep_name.indexOf('ecs') > -1
         && (
            (dep_name.indexOf('backend') > -1)
            || (dep_name.indexOf('storage') > -1)
         )
      ) {
         const dep_path = package_paths_map.get(dep_name);

         if (dep_path) {
            try {
               const dep_pkg_json = JSON.parse(
                  await fs.readFile(path.join(dep_path, 'package.json'), 'utf-8')
               );

               if (dep_pkg_json.guerrero_strategies) {
                  const backend_strategies = Array.isArray(dep_pkg_json.guerrero_strategies)
                     ? dep_pkg_json.guerrero_strategies
                     : [dep_pkg_json.guerrero_strategies];

                  console.log(`[builder] inferred strategy '${backend_strategies[0]}' from dependency '${dep_name}'`);

                  return backend_strategies as GuerreroStrategy[];
               }
            } catch (e) {
            }
         }
      }
   }

   return ['native'];
}

export async function discover_file_dependencies(
   entry_points: string[],
   valid_roots: string[]
): Promise<string[]> {
   const resolved_files = new Set<string>();
   const queue = [...entry_points.map(p => path.resolve(p))];
   const visited = new Set<string>(queue);

   const SWC_PARSER_OPTIONS: swc.ParseOptions = {
      syntax: 'typescript',
      tsx: false,
      decorators: true,
      dynamicImport: true,
   };

   while (queue.length > 0) {
      const current_file = queue.shift()!;
      resolved_files.add(current_file);

      try {
         const content = await fs.readFile(current_file, 'utf-8');
         const ast = await swc.parse(content, SWC_PARSER_OPTIONS);

         const import_visitor = new ImportVisitor();
         import_visitor.visitModule(ast);

         for (const source_path of import_visitor.module_paths) {
            try {
               const resolved = await Bun.resolve(source_path, path.dirname(current_file));
               let final_source_path = map_dist_to_src(resolved);

               try {
                  final_source_path = await fs.realpath(final_source_path);
               } catch (e) {
                  // ignore
               }

               if (
                  !visited.has(final_source_path)
                  && !final_source_path.includes('node_modules')
                  && valid_roots.some(root => final_source_path.startsWith(root))
               ) {
                  if (await Bun.file(final_source_path).exists()) {
                     visited.add(final_source_path);
                     queue.push(final_source_path);
                  }
               }
            } catch (e) {
               // ignore
            }
         }
      } catch (e) {
         console.warn(`[discover_file_dependencies] failed to parse or read file: ${current_file}`, e);
      }
   }

   return [...resolved_files];
}

let rebuild_debounce_timer: NodeJS.Timeout | null = null;
let is_rebuilding = false;

const watchers: FSWatcher[] = [];

export async function run_build_orchestrator(
   project_root_path: string,
   options: RunOrderedBuildsOptions
): Promise<void> {
   const orchestrator_name = options?.orchestrator_name ?? 'build';
   const watch_mode = options?.watch ?? false;

   const skip_initial_build = watch_mode
      && (options?.skip_initial_build_on_watch ?? false);

   let package_compilation_order: string[] = [];
   let dependency_graph: Map<string, { name: string; dependencies: Record<string, string>; }> | undefined;
   let reverse_dependency_graph: Map<string, string[]> = new Map();
   let package_name_to_path_map: Map<string, string> = new Map();

   const build_packages = async (
      package_paths_to_build: Set<string>
   ): Promise<void> => {
      const ordered_subset_to_build = package_compilation_order.filter(p => package_paths_to_build.has(p));
      let failed_packages_count = 0;

      const log_prefix = `[${orchestrator_name}] `;

      for (const pkg_path of ordered_subset_to_build) {
         try {
            await execute_package_build_commands(pkg_path, project_root_path, log_prefix);
         } catch (e) {
            failed_packages_count++;
         }
      }

      console.info(`\n--- ${orchestrator_name} incremental build summary ---`);

      if (failed_packages_count === 0) {
         console.info(`${ordered_subset_to_build.length} package(s) compiled successfully`);
      } else {
         const error_message = `${failed_packages_count} package(s) failed to compile`;

         console.error(error_message);

         if (!watch_mode) {
            throw new Error(error_message);
         }
      }
   };

   const build_logic = async () => {
      console.info(`\n[${orchestrator_name}] starting full build...`);

      package_compilation_order = await find_workspace_packages(project_root_path);
      package_compilation_order.sort((a, b) => a.localeCompare(b));

      console.info(`[${orchestrator_name}] found ${package_compilation_order.length} packages to build`);

      for (const pkg of package_compilation_order) {
         console.log(`  - ${pkg}`);
      }

      if (package_compilation_order.length === 0) {
         console.error(`[${orchestrator_name}] no packages found. build cannot continue`);

         process.exit(1);
      }

      await populate_package_path_to_name_map(package_compilation_order, project_root_path, orchestrator_name);

      await build_packages(new Set(package_compilation_order));
   };

   if (!skip_initial_build) {
      await build_logic();
   }

   if (watch_mode) {
      console.info(`\n[${orchestrator_name}] starting watch mode...`);

      const all_package_paths = await find_workspace_packages(project_root_path);

      dependency_graph = await get_workspace_dependency_graph(project_root_path, all_package_paths);
      package_name_to_path_map = new Map([...PACKAGE_PATH_TO_NAME.entries()].map(([k, v]) => [v, k]));

      reverse_dependency_graph.clear();

      for (const [pkg_name, pkg_info] of dependency_graph.entries()) {
         for (const dep_name in pkg_info.dependencies) {
            if (dependency_graph.has(dep_name)) {
               if (!reverse_dependency_graph.has(dep_name)) {
                  reverse_dependency_graph.set(dep_name, []);
               }

               reverse_dependency_graph.get(dep_name)!.push(pkg_name);
            }
         }
      }

      let packages_changed = new Set<string>();
      let full_rebuild_needed = false;

      const debounced_rebuild = async () => {
         if (is_rebuilding) {
            return;
         }

         is_rebuilding = true;

         try {
            if (full_rebuild_needed) {
               console.info(`\n[${orchestrator_name} watch] structural change detected, starting full rebuild...`);

               await build_logic();
            } else if (packages_changed.size > 0) {
               console.info(`\n[${orchestrator_name} watch] change detected, starting incremental rebuild...`);

               const packages_to_rebuild = new Set<string>();
               const queue = [...packages_changed];
               const visited = new Set<string>(queue);

               while (queue.length > 0) {
                  const pkg_path = queue.shift()!;
                  const pkg_name = PACKAGE_PATH_TO_NAME.get(pkg_path);

                  packages_to_rebuild.add(pkg_path);

                  if (pkg_name) {
                     const dependents = reverse_dependency_graph.get(pkg_name) || [];

                     for (const dependent_name of dependents) {
                        const dependent_path = package_name_to_path_map.get(dependent_name);

                        if (dependent_path && !visited.has(dependent_path)) {
                           visited.add(dependent_path);
                           queue.push(dependent_path);
                        }
                     }
                  }
               }
               await build_packages(packages_to_rebuild);
            }
         } catch (e) {
            // ignore
         } finally {
            packages_changed.clear();
            full_rebuild_needed = false;
            is_rebuilding = false;

            console.info(`[${orchestrator_name} watch] rebuild cycle finished. watching for changes...`);
         }
      };

      const trigger_rebuild = () => {
         if (rebuild_debounce_timer) {
            clearTimeout(rebuild_debounce_timer);
         }

         rebuild_debounce_timer = setTimeout(debounced_rebuild, DEBOUNCE_DELAY_MS);
      };

      for (const pkg_path of all_package_paths) {
         const src_dir_to_watch = path.resolve(project_root_path, pkg_path, 'src');

         try {
            await fs.access(src_dir_to_watch);

            const watcher = fs_watch(
               src_dir_to_watch,
               {
                  recursive: true
               },
               (
                  event_type,
                  filename
               ) => {
                  if (
                     filename
                     && !filename.includes('__generated__')
                  ) {
                     if (event_type === 'rename') {
                        full_rebuild_needed = true;
                     }

                     packages_changed.add(pkg_path);
                     trigger_rebuild();
                  }
               }
            );

            watcher.on('error', (e) => console.error(`[${orchestrator_name} watch] error watching ${src_dir_to_watch}:`, e));

            watchers.push(watcher);
         } catch (e) {
            // ignore
         }
      }

      console.info(`[${orchestrator_name}] watching ${watchers.length} package source directories...`);

      if (skip_initial_build) {
         console.info('[build script] --skip-initial-build provided. watching for changes...');
      }

      process.on('SIGINT', () => {
         console.info(`\n[${orchestrator_name}] watch mode interrupted. closing watchers...`);

         for (const watcher of watchers) {
            watcher.close();
         }

         if (rebuild_debounce_timer) {
            clearTimeout(rebuild_debounce_timer);
         }

         console.info(`[${orchestrator_name}] watchers closed. exiting.`);

         process.exit(0);
      });
   }
}