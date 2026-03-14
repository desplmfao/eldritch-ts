'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/codegen/handlers/imports.ts
 */

import { default as path } from 'node:path';

import type { TypeIdentifier } from '@eldritch-engine/type-utils/builder/registry';

import { normalize_path } from '@eldritch-engine/utils/misc';

import type { CodegenStrategyBase } from '@self/codegen/factory';

/** generates the final import statements for a transformed file */
export function generate_import_statements(
   strategy: CodegenStrategyBase
): string {
   const import_map = strategy.get_import_map();
   const grouped_imports = new Map<string, Set<string>>();

   const existing_imports = strategy.current_file_path
      ? strategy.registry.import_maps.get(normalize_path(strategy.current_file_path))
      : null;

   for (const imp of strategy.file_local_imports) {
      let resolved_key: TypeIdentifier;

      if (strategy.explicit_import_resolutions.has(imp)) {
         resolved_key = {
            name: imp,
            file_path: strategy.explicit_import_resolutions.get(imp)!
         };
      } else {
         resolved_key = strategy.current_file_path
            ? strategy.registry.resolve_canonical_identifier(imp, strategy.current_file_path)
            : {
               name: imp,
               file_path: ''
            };
      }

      const lookup_key = resolved_key.name ?? imp;

      const alias = strategy.get_alias_for_user_type(lookup_key, resolved_key.file_path);
      const name_to_check_for_existence = alias ?? imp;

      if (existing_imports?.has(name_to_check_for_existence)) {
         continue;
      }

      const raw_import_path = import_map.get(imp);

      if (raw_import_path) {
         let pkg_path = strategy.registry.resolve_import_path_to_absolute(raw_import_path);

         if (
            path.isAbsolute(pkg_path)
            && !path.extname(pkg_path)
         ) {
            pkg_path += '.ts';
         }

         if (!grouped_imports.has(pkg_path)) {
            grouped_imports.set(pkg_path, new Set());
         }

         grouped_imports.get(pkg_path)!.add(imp);

         continue;
      }

      const metadata = strategy.registry.get_class_metadata(lookup_key, undefined, resolved_key.file_path);

      if (
         metadata
         && (
            metadata.is_reflectable
            || metadata.definition_type === 'enum'
         )
      ) {
         if (metadata.file_path === strategy.current_file_path) {
            continue;
         }

         let relative_path = path.relative(path.dirname(strategy.current_file_path!), metadata.file_path).replace(/\\/g, '/').replace(/\.ts$/, '');

         if (!relative_path.startsWith('.')) {
            relative_path = `./${relative_path}`;
         }

         if (!grouped_imports.has(relative_path)) {
            grouped_imports.set(relative_path, new Set());
         }

         const original_name = metadata.class_name;

         if (
            alias
            && alias !== original_name
         ) {
            grouped_imports.get(relative_path)!.add(`${original_name} as ${alias}`);
         } else {
            grouped_imports.get(relative_path)!.add(original_name);
         }
      }
   }

   if (
      strategy.current_file_internal_imports
      && strategy.current_file_internal_imports.size > 0
   ) {
      const absolute_internal_views_path = normalize_path(path.join(strategy.project_root_path, strategy.guerrero_internal_views_path));
      let relative_path = path.relative(path.dirname(strategy.current_file_path!), absolute_internal_views_path).replace(/\\/g, '/').replace(/\.ts$/, '');

      if (!relative_path.startsWith('.')) {
         relative_path = `./${relative_path}`;
      }

      if (!grouped_imports.has(relative_path)) {
         grouped_imports.set(relative_path, new Set());
      }

      for (const internal_imp of strategy.current_file_internal_imports) {
         grouped_imports.get(relative_path)!.add(internal_imp);
      }
   }

   let output = '';

   for (const [pkg, names] of grouped_imports.entries()) {
      const sorted_names = [...names].sort().join(', ');

      output += `import { ${sorted_names} } from '${pkg}';\n`;
   }

   return output;
}