'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/utils/src/misc.ts
 */

import { Glob } from 'bun';

import { default as path } from 'node:path';
import { default as fs } from 'node:fs/promises';
import { constants as fs_constants } from 'node:fs';

// TODO: implement browser version
export function normalize_path(file_path: string): string {
   if (
      file_path.startsWith('.')
      || file_path.startsWith('/')
      || file_path.startsWith('~')
      || /^[a-zA-Z]:\\/.test(file_path)
   ) {
      return path.resolve(file_path).split(path.sep).join('/');
   }

   return file_path.split(path.sep).join('/');
}

export async function find_git_root(start_dir: string): Promise<string | undefined> {
   let current_dir: string = normalize_path(start_dir);

   while (true) {
      const git_path: string = path.join(current_dir, '.git');

      try {
         await fs.access(git_path, fs_constants.F_OK);

         return current_dir;
      } catch (e) {
         if (e.code !== 'ENOENT') {
            throw e;
         }

         // skip
      }

      const parent_dir: string = path.dirname(current_dir);

      if (parent_dir === current_dir) {
         return;
      }

      current_dir = parent_dir;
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
                  (
                     pattern.startsWith(`"`)
                     && pattern.endsWith(`"`)
                  )
                  || (
                     pattern.startsWith(`'`)
                     && pattern.endsWith(`'`)
                  )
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

export function gitignore_to_regex(rule: string): RegExp {
   let pattern = rule.replace(/[.+^${}()|[\]\\]/g, '\\$&');

   if (pattern.endsWith('/')) {
      pattern = pattern.slice(0, -1);
   }

   pattern = pattern.replace(/\*\*/g, '.*');
   pattern = pattern.replace(/\*/g, '[^/]*');
   pattern = pattern.replace(/\?/g, '.');

   if (pattern.startsWith('/')) {
      pattern = '^' + pattern.slice(1);
   } else {
      pattern = '(^|/)' + pattern;
   }

   pattern = pattern + '($|/)';

   return new RegExp(pattern);
}

export async function load_gitignore_regexes(project_root: string): Promise<RegExp[]> {
   const regexes: RegExp[] = [];

   const gitignore_path = path.join(project_root, '.gitignore');

   try {
      const content = await fs.readFile(gitignore_path, 'utf-8');
      const lines = content.split('\n');

      for (const line of lines) {
         const trimmed = line.trim();

         if (
            !trimmed
            || trimmed.startsWith('#')
         ) {
            continue;
         }

         if (trimmed.startsWith('!')) {
            continue;
         }

         try {
            regexes.push(gitignore_to_regex(trimmed));
         } catch {
            // ignore
         }
      }
   } catch {
      // ignore
   }

   return regexes;
}

export async function resolve_pnpm_workspace_roots(project_root: string): Promise<string[]> {
   const roots = new Set<string>();

   const patterns = await get_pnpm_workspace_patterns(project_root);
   const ignore_regexes = await load_gitignore_regexes(project_root);

   for (const pattern of patterns) {
      if (pattern.startsWith('!')) {
         continue;
      }

      let search_base = project_root;
      let glob_pattern = pattern;

      if (pattern.includes('..')) {
         const parts = pattern.split(/\/|\\/);
         const first_glob_index = parts.findIndex(p => p.includes('*'));

         if (first_glob_index > -1) {
            const static_path = parts.slice(0, first_glob_index).join('/');

            search_base = path.resolve(project_root, static_path);
            glob_pattern = parts.slice(first_glob_index).join('/');
         } else {
            const direct_path = path.resolve(project_root, pattern);

            try {
               const stat = await fs.stat(direct_path);
               const rel_path = path.relative(project_root, direct_path);
               const normalized_rel = rel_path.split(path.sep).join('/');

               const is_ignored = ignore_regexes.some(r => r.test(normalized_rel));

               if (
                  stat.isDirectory()
                  && !is_ignored
               ) {
                  roots.add(normalize_path(direct_path));
               }
            } catch {
               // ignore
            }

            continue;
         }
      }

      try {
         const glob = new Glob(glob_pattern);

         for await (const match of glob.scan({ cwd: search_base, absolute: true, onlyFiles: false })) {
            const stat = await fs.stat(match);

            if (stat.isDirectory()) {
               const normalized_full_path = normalize_path(match);

               const rel_path = path.relative(project_root, match);
               const normalized_rel = rel_path.split(path.sep).join('/');

               const is_ignored = ignore_regexes.some(r => r.test(normalized_rel));

               if (!is_ignored) {
                  roots.add(normalized_full_path);
               }
            }
         }
      } catch {
         // ignore
      }
   }

   return Array.from(roots);
}

export async function find_all_source_roots(project_root: string): Promise<string[]> {
   const source_roots = new Set<string>();

   source_roots.add(normalize_path(path.join(project_root, 'src')));

   // check pnpm-workspace.yaml
   const pnpm_workspace_roots = await resolve_pnpm_workspace_roots(project_root);

   for (const root of pnpm_workspace_roots) {
      try {
         await fs.access(path.join(root, 'package.json'));

         source_roots.add(normalize_path(root));

         const src_path = path.join(root, 'src');

         try {
            await fs.access(src_path);

            source_roots.add(normalize_path(src_path));
         } catch {
            // ignore
         }
      } catch {
         // ignore
      }
   }

   return Array.from(source_roots);
}

const package_root_cache = new Map<string, { package_root: string; package_name: string; } | null>();

export async function find_package_root_and_name(
   start_dir: string
): Promise<{
   package_root: string;
   package_name: string;
} | null> {
   const resolved_start_dir = normalize_path(path.resolve(start_dir));

   if (package_root_cache.has(resolved_start_dir)) {
      return package_root_cache.get(resolved_start_dir) ?? null;
   }

   let current_dir: string = resolved_start_dir;

   while (true) {
      const package_json_path: string = path.join(current_dir, 'package.json');

      try {
         await fs.access(package_json_path, fs_constants.R_OK);

         try {
            const content = await fs.readFile(package_json_path, 'utf-8');
            const data = JSON.parse(content);

            if (data && typeof data.name === 'string') {
               const result = {
                  package_root: current_dir,
                  package_name: data.name
               };

               package_root_cache.set(resolved_start_dir, result);
               package_root_cache.set(current_dir, result);

               return result;
            } else {
               console.warn(`found package.json at ${current_dir} but it's missing a 'name' field.`);
            }
         } catch (parse_or_read_error: any) {
            console.warn(`error reading/parsing package.json at ${current_dir}: ${parse_or_read_error.message}`);
         }

      } catch (access_error: any) {
         if (access_error.code !== 'ENOENT') {
            console.warn(`error accessing ${package_json_path}: ${access_error.message}`);
         }
      }

      const parent_dir: string = path.dirname(current_dir);

      if (parent_dir === current_dir) {
         package_root_cache.set(resolved_start_dir, null);

         return null;
      }

      current_dir = parent_dir;
   }
}

export async function find_source_files_recursive(
   dir: string,
   extensions: string[],
   exclude: (string | RegExp)[] = [
      'node_modules',
      'dist',
      '__generated__',
      /.*-dist$/,
      /^\./
   ]
): Promise<string[]> {
   const files: string[] = [];

   try {
      const entries = await fs.readdir(dir, { withFileTypes: true });

      for (const entry of entries) {
         const full_path = normalize_path(path.join(dir, entry.name));

         if (entry.isDirectory()) {
            const is_excluded = exclude.some(
               (rule) => {
                  if (typeof rule === 'string') {
                     return entry.name === rule;
                  }

                  return rule.test(entry.name);
               }
            );

            if (!is_excluded) {
               files.push(...await find_source_files_recursive(full_path, extensions, exclude));
            }
         } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
            files.push(full_path);
         }
      }
   } catch (e: any) {
      if (e.code !== 'ENOENT') {
         console.warn(`could not read directory ${dir}: ${e.message}`);
      }
   }

   return files;
}