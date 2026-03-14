'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/scripts/generate_docs.ts
 */

import { default as path } from 'node:path';
import { default as fs } from 'node:fs/promises';

import { BuildTimeRegistry } from '../src/engine/packages/guerrero/guerrero-core/src/builder/registry';

import { resolve_all_packages } from '@eldritch-engine/builder-core/index';

import { find_git_root } from '@eldritch-engine/utils/misc';
import { ENV } from '@eldritch-engine/utils/env';

function replacer(key: string, value: any) {
   if (typeof value === 'bigint') {
      return value.toString() + 'n';
   }

   if (value instanceof Map) {
      return Object.fromEntries(value);
   }

   if (value instanceof Set) {
      return Array.from(value);
   }

   return value;
}

async function main() {
   console.info('--- starting documentation generation ---');

   const start_time = performance.now();

   const project_root = await find_git_root(process.cwd())
      || process.cwd();

   let pkg_json: { name?: string; } = {};

   try {
      pkg_json = JSON.parse(await fs.readFile(path.join(project_root, 'package.json'), 'utf-8'));
   } catch (e) {
      // ignore
   }

   const all_packages = await resolve_all_packages(project_root);

   const registry = new BuildTimeRegistry(project_root, all_packages.all_source_roots, all_packages.package_paths_map);

   // @ts-expect-error
   registry.resolver = { resolve: () => { } };
   registry.calculator = { calculate_schema_layout: () => { }, currently_calculating: new Set() };

   console.info('analyzing project structure (including documentation mode)...');

   await registry.analyze_project({
      verbose: ENV.VERBOSE_BUILDTIME,
      guerrero_internal_views_path: undefined,
      exclude_tests: true,
      capture_docs: true,
   });

   const all_metadata = [];

   for (const map of registry.metadata.values()) {
      all_metadata.push(...map.values());
   }

   const classes = all_metadata
      .filter(m => m.definition_type === 'struct')
      .sort((a, b) => a.class_name.localeCompare(b.class_name));

   const enums = all_metadata
      .filter(m => m.definition_type === 'enum')
      .sort((a, b) => a.class_name.localeCompare(b.class_name));

   const functions = [];
   const interfaces = [];
   const type_aliases = [];
   const constants = [];

   for (const map of registry.functions.values()) {
      functions.push(...map.values());
   }

   for (const map of registry.interfaces.values()) {
      interfaces.push(...map.values());
   }

   for (const map of registry.type_aliases.values()) {
      type_aliases.push(...map.values());
   }

   for (const map of registry.constants.values()) {
      constants.push(...map.values());
   }

   const documentation_data = {
      generated_at: new Date().toISOString(),
      project_name: pkg_json.name || 'eldritch-engine',
      stats: {
         class_count: classes.length,
         enum_count: enums.length,
         function_count: functions.length,
         interface_count: interfaces.length,
         type_alias_count: type_aliases.length,
         constant_count: constants.length,
      },
      classes,
      enums,
      functions: functions.sort((a, b) => a.name.localeCompare(b.name)),
      interfaces: interfaces.sort((a, b) => a.name.localeCompare(b.name)),
      type_aliases: type_aliases.sort((a, b) => a.name.localeCompare(b.name)),
      constants: constants.sort((a, b) => a.name.localeCompare(b.name)),
   };

   const output_dir = path.join(project_root, 'docs-json');
   const output_file = path.join(output_dir, 'documentation.json');

   await fs.mkdir(output_dir, { recursive: true });

   console.info('serializing metadata to json...');

   await fs.writeFile(output_file, JSON.stringify(documentation_data, replacer, 3), 'utf-8');

   const duration = (performance.now() - start_time).toFixed(2);

   console.info(`\n--- documentation generated in ${duration}ms ---`);
   console.info(`output path: ${output_file}`);
}

await main();