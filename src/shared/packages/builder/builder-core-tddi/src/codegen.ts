'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/builder/builder-core-tddi/src/codegen.ts
 */

import { default as path } from 'node:path';

import type {
   FileTDDIMetadata,
   ImportInfo,
} from '@eldritch-engine/type-utils/tddi/index';

import type { InjectionGeneratorRegistry } from '@self/generators/registry';

function get_relative_import_path(
   from_file: string,
   to_file: string
): string {
   let relative = path.relative(path.dirname(from_file), to_file);

   if (!relative.startsWith('.')) {
      relative = './' + relative;
   }

   return relative.replace(/\.ts$/, '');
}

export function generate_tddi_code(
   file_path: string,
   file_metadata: FileTDDIMetadata,
   import_map: Map<string, ImportInfo>,
   generator_registry: InjectionGeneratorRegistry,
   extra_imports: Set<string> = new Set()
): string {
   const imports_to_add: Map<string, Set<string>> = new Map();

   const add_import = (
      name: string,
      source_info?: ImportInfo
   ) => {
      let import_path: string | undefined;

      if (
         source_info
         && source_info.resolved_source_path
      ) {
         import_path = source_info.source_path.startsWith('.')
            ? get_relative_import_path(file_path, source_info.resolved_source_path)
            : source_info.source_path;
      } else {
         import_path = generator_registry.import_map.get(name);
      }

      if (!import_path) {
         return;
      }

      if (!imports_to_add.has(import_path)) {
         imports_to_add.set(import_path, new Set());
      }

      imports_to_add.get(import_path)!.add(name);
   };

   let all_generated_calls = '';
   let property_init_blocks = '';

   const is_in_reflect = file_path.includes('@eldritch-engine/reflect/');

   for (const name of extra_imports) {
      add_import(name, import_map.get(name));
   }

   for (const class_name in file_metadata) {
      add_import(class_name, import_map.get(class_name));

      const class_data = file_metadata[class_name]!;

      for (const method_name in class_data.methods) {
         const method_metadata = class_data.methods[method_name]!;
         const injection_map_entries: string[] = [];

         all_generated_calls += `define_metadata('eldritch:is_di_target', true, ${class_name}.prototype, '${method_name}');\n`;

         for (const param_index in method_metadata) {
            const injection = method_metadata[param_index]!;
            const generator = generator_registry.get(injection.marker_type_name);

            if (!generator) {
               continue;
            }

            const required_imports = generator.get_required_imports(injection, generator_registry);

            for (const name of required_imports) {
               add_import(name, import_map.get(name));
            }

            if (generator.generate_code) {
               const injection_object_code = generator.generate_code(injection, generator_registry);

               injection_map_entries.push(`[${param_index}, ${injection_object_code}]`);
            }
         }

         if (injection_map_entries.length > 0) {
            all_generated_calls += `define_all_injection_metadata(${class_name}.prototype, '${method_name}', new Map([${injection_map_entries.join(', ')}]));\n`;
         }
      }

      const properties = class_data.properties;

      if (Object.keys(properties).length > 0) {
         let init_body = '';
         let free_body = '';

         for (const prop_name in properties) {
            const meta = properties[prop_name]!;
            const generator = generator_registry.get(meta.marker_type_name);

            if (generator) {
               const required_imports = generator.get_required_imports(meta, generator_registry);

               for (const name of required_imports) {
                  add_import(name, import_map.get(name));
               }

               if (generator.generate_property_init_code) {
                  init_body += generator.generate_property_init_code(meta, prop_name, generator_registry);
               }

               if (generator.generate_property_free_code) {
                  free_body += generator.generate_property_free_code(meta, prop_name, generator_registry);
               }
            }
         }

         // TODO: make this in the locals generator instead of hardcoded here
         if (init_body) {
            property_init_blocks += `${class_name}.prototype.z_$locals_init = function(world) {${init_body}\n};\n`;
            property_init_blocks += `${class_name}.prototype[Symbol.dispose] = function() { this.z_$locals_free(); };\n`;
         }

         if (free_body) {
            property_init_blocks += `${class_name}.prototype.z_$locals_free = function() {${free_body}\n};\n`;
         }
      }
   }

   if (
      all_generated_calls.length === 0
      && property_init_blocks.length === 0
      && extra_imports.size === 0
   ) {
      return '';
   }

   let code = '\n';

   if (is_in_reflect) {
      code += `import { define_metadata, define_all_injection_metadata } from '@self/index';\n`;
   } else {
      code += `import { define_metadata, define_all_injection_metadata } from '@eldritch-engine/reflect/index';\n`;
   }

   for (const [import_path, names] of imports_to_add) {
      code += `import { ${[...names].join(', ')} } from '${import_path}';\n`;
   }

   code += `\n${all_generated_calls}\n`;
   code += `\n${property_init_blocks}\n`;

   return code;
}