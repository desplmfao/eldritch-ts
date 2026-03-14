'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/utils/src/workspace.ts
 */

import { Glob } from 'bun';

import { default as path } from 'node:path';
import { default as fs } from 'node:fs/promises';

import { normalize_path } from '@self/misc';

export const PACKAGE_PATH_TO_NAME: Map<string, string> = new Map();

/**
 * finds all packages in the workspace by following pnpm-workspace.yaml patterns
 *
 * if no workspace file is found, it defaults to searching the 'src' directory
 * 
 * @param project_root - the absolute path to the project root
 * @param fallback_dir - the directory to scan if pnpm-workspace.yaml is missing
 * 
 * @returns an array of package paths relative to project_root
 */
export async function find_workspace_packages(
   project_root: string,
   fallback_dir: string = 'src'
): Promise<string[]> {
   const patterns = await get_pnpm_workspace_patterns(project_root);
   const normalized_root = normalize_path(project_root);

   if (patterns.length === 0) {
      console.warn(`no pnpm-workspace.yaml found in ${normalized_root}. falling back to '${fallback_dir}'`);

      const packages: string[] = [];

      await find_workspace_packages_search(packages, normalized_root, path.join(normalized_root, fallback_dir));

      return packages;
   }

   const include_patterns: string[] = [];
   const exclude_patterns: string[] = [];

   for (const pattern of patterns) {
      if (pattern.startsWith('!')) {
         exclude_patterns.push(pattern.slice(1));
      } else {
         include_patterns.push(pattern);
      }
   }

   const found_package_paths = new Set<string>();
   const exclude_globs = exclude_patterns.map(p => new Glob(p));

   for (const include_pattern of include_patterns) {
      const search_pattern = include_pattern.endsWith('/')
         ? `${include_pattern}package.json`
         : `${include_pattern}/package.json`;

      const glob = new Glob(search_pattern);

      for await (const pkg_json_path of glob.scan({ cwd: normalized_root, absolute: true })) {
         const package_dir = path.dirname(pkg_json_path);
         const relative_package_path = path.relative(normalized_root, package_dir);
         const normalized_rel_path = relative_package_path.split(path.sep).join('/');

         const is_excluded = exclude_globs.some((g) => g.match(normalized_rel_path));

         if (!is_excluded) {
            found_package_paths.add(normalized_rel_path);
         }
      }
   }

   return Array.from(found_package_paths);
}

/**
 * recursive search for directories containing package.json
 *
 * @internal
 */
export async function find_workspace_packages_search(
   packages: string[],
   project_root: string,
   current_dir: string
) {
   try {
      const entries = await fs.readdir(current_dir, { withFileTypes: true });

      if (
         entries.some((entry) => {
            return entry.isFile()
               && entry.name === 'package.json';
         })
      ) {
         packages.push(path.relative(project_root, current_dir).split(path.sep).join('/'));

         return;
      }

      const sub_dir_promises = entries
         .filter((e) => {
            return e.isDirectory()
               && e.name !== 'node_modules'
               && !e.name.startsWith('.')
               && e.name !== 'dist'
               && e.name !== '__generated__';
         })
         .map((dir_entry) => find_workspace_packages_search(packages, project_root, path.join(current_dir, dir_entry.name)));

      await Promise.all(sub_dir_promises);
   } catch (err: any) {
      if (err.code !== 'ENOENT') {
         console.warn(`[find_workspace_packages] could not search directory ${current_dir}: ${err.message}`);
      }
   }
}

export async function get_pnpm_workspace_patterns(project_root: string): Promise<string[]> {
   const workspace_file = path.join(project_root, 'pnpm-workspace.yaml');

   try {
      await fs.access(workspace_file);

      const content = await fs.readFile(workspace_file, 'utf-8');
      const lines = content.split('\n');
      const patterns: string[] = [];

      let inside_packages = false;

      for (let line of lines) {
         const comment_idx = line.indexOf('#');

         if (comment_idx > -1) {
            line = line.substring(0, comment_idx);
         }

         line = line.trim();

         if (!line) {
            continue;
         }

         if (line.startsWith('packages:')) {
            inside_packages = true;

            continue;
         }

         if (inside_packages) {
            if (line.startsWith('-')) {
               let pattern = line.substring(1).trim();

               if (
                  (pattern.startsWith(`"`) && pattern.endsWith(`"`))
                  || (pattern.startsWith(`'`) && pattern.endsWith(`'`))
               ) {
                  pattern = pattern.slice(1, -1);
               }

               patterns.push(pattern);
            } else if (/^[a-zA-Z0-9_-]+:/.test(line)) {
               inside_packages = false;
            }
         }
      }

      return patterns;
   } catch {
      return [];
   }
}

export async function get_workspace_dependency_graph(
   project_root: string,
   package_paths: string[]
): Promise<
   Map<
      string,
      {
         name: string;
         dependencies: Record<string, string>;
      }
   >
> {
   const dependency_graph = new Map<
      string,
      {
         name: string;
         dependencies: Record<string, string>;
      }
   >();

   for (const pkg_path of package_paths) {
      try {
         const full_pkg_path = path.resolve(project_root, pkg_path);

         const pkg_json_path = path.join(full_pkg_path, 'package.json');
         const pkg_json_content = await fs.readFile(pkg_json_path, 'utf-8');
         const pkg_json = JSON.parse(pkg_json_content);

         if (pkg_json.name) {
            dependency_graph.set(
               pkg_json.name,
               {
                  name: pkg_json.name,
                  dependencies: {
                     ...pkg_json.dependencies,
                     ...pkg_json.devDependencies,
                     ...pkg_json.peerDependencies,
                  },
               }
            );
         }
      } catch (e) {
         // ignore
      }
   }

   return dependency_graph;
}

export async function get_package_paths_map(
   project_root: string,
   package_paths: string[]
): Promise<Map<string, string>> {
   const map = new Map<string, string>();

   for (const pkg_path of package_paths) {
      try {
         const full_pkg_path = path.resolve(project_root, pkg_path);

         const pkg_json_path = path.join(full_pkg_path, 'package.json');
         const pkg_json_content = await fs.readFile(pkg_json_path, 'utf-8');
         const pkg_json = JSON.parse(pkg_json_content);

         if (pkg_json.name) {
            map.set(pkg_json.name, full_pkg_path);
         }
      } catch (e) {
         // ignore
      }
   }

   return map;
}

export async function populate_package_path_to_name_map(
   package_compilation_order: string[],
   project_root_path: string,
   orchestrator_name: string
): Promise<void> {
   PACKAGE_PATH_TO_NAME.clear();

   const package_json_promises = package_compilation_order.map(async (pkg_path) => {
      const full_pkg_json_path = path.resolve(project_root_path, pkg_path, 'package.json');

      try {
         const content = await fs.readFile(full_pkg_json_path, 'utf-8');
         const data = JSON.parse(content);

         if (
            data.name
            && typeof data.name === 'string'
         ) {
            return {
               path: pkg_path,
               name: data.name,
            };
         }
      } catch (e: any) {
         console.warn(`[${orchestrator_name}] warning: could not read/parse package.json for ${pkg_path}: ${e.message}`);
      }

      return null;
   });

   const package_jsons_data_raw = await Promise.all(package_json_promises);
   const package_jsons_data = package_jsons_data_raw.filter(p => p != null)!;

   for (const { path: pkg_path, name } of package_jsons_data) {
      PACKAGE_PATH_TO_NAME.set(pkg_path, name);
   }
}

export function get_transitive_dependency_paths(
   start_package_name: string,
   dep_graph: Map<
      string,
      {
         name: string;
         dependencies: Record<string, string>;
      }
   >,
   package_paths_map: Map<string, string>
): string[] {
   const resolved_paths = new Set<string>();
   const queue = [start_package_name];
   const visited = new Set<string>([start_package_name]);

   while (queue.length > 0) {
      const current_pkg_name = queue.shift()!;
      const pkg_path = package_paths_map.get(current_pkg_name);

      if (pkg_path) {
         resolved_paths.add(path.join(pkg_path, 'src'));
      }

      const dep_info = dep_graph.get(current_pkg_name);

      if (dep_info?.dependencies) {
         for (const dep_name in dep_info.dependencies) {
            if (
               !visited.has(dep_name)
               && dep_graph.has(dep_name)
            ) {
               visited.add(dep_name);
               queue.push(dep_name);
            }
         }
      }
   }

   return [...resolved_paths];
}