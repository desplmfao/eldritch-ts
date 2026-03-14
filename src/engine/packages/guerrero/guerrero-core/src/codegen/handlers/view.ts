'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/codegen/handlers/view.ts
 */

import { FileOrigin } from '@eldritch-engine/type-utils/builder/origin';
import type { TypeIdentifier } from '@eldritch-engine/type-utils/builder/registry';
import type { MetadataClassExtracted, InterfaceMetadata, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';

import { normalize_path } from '@eldritch-engine/utils/misc';

import type { CodegenStrategyBase } from '@self/codegen/factory';

import { TypeParser, stringify_type_node } from '@self/layout/parser';
import { sanitize_type_for_name } from '@self/utils/schema';
import { CodegenError } from '@self/codegen/error';

/** recursively generates (or retrieves) a complete class and its schema for a given complex type string */
export function get_or_generate_view_and_schema_for_type(
   strategy: CodegenStrategyBase,
   //
   type_string: string,
   context_path?: string,
   //
   options?: {
      use_deep_equality?: boolean;
      visited_aliases: Set<string>;
   }
): {
   class_name: string;
   schema: SchemaLayout;
} {
   const original_file_path = strategy.current_file_path;

   if (context_path) {
      strategy.current_file_path = normalize_path(context_path);
   }

   try {
      let alias_target = strategy.registry.get_type_alias_target(type_string, strategy.current_file_path!);
      let alias_context_path = strategy.current_file_path;

      if (
         !alias_target
         && strategy.current_file_path
      ) {
         const resolved_id = strategy.registry.resolve_canonical_identifier(type_string, strategy.current_file_path);

         if (
            resolved_id
            && resolved_id.file_path !== strategy.current_file_path
         ) {
            alias_target = strategy.registry.get_type_alias_target(resolved_id.name, resolved_id.file_path);

            if (alias_target) {
               alias_context_path = resolved_id.file_path;
            }
         }
      }

      if (alias_target === type_string) {
         alias_target = undefined;
      }

      if (alias_target) {
         const metadata = strategy.registry.get_class_metadata(type_string, undefined, strategy.current_file_path);

         if (metadata?.alias_mode !== 'extend') {
            if (options?.visited_aliases?.has(alias_target)) {
               throw new Error(`circular alias detected: ${type_string} -> ${alias_target}`);
            }

            const visited = options?.visited_aliases || new Set<string>();
            visited.add(type_string);

            return strategy.get_or_generate_view_and_schema_for_type(
               alias_target,
               alias_context_path,
               {
                  ...options,
                  visited_aliases: visited
               }
            );
         }
      }

      let metadata_map: MetadataClassExtracted | InterfaceMetadata | undefined = strategy.registry.get_class_metadata(type_string, undefined, strategy.current_file_path);

      if (!metadata_map) {
         metadata_map = strategy.registry.get_interface_metadata(type_string, undefined, strategy.current_file_path);
      }

      if (
         metadata_map
         && 'is_reflectable' in metadata_map
         && metadata_map.is_reflectable
         && metadata_map.definition_type === 'struct'
      ) {
         const schema = strategy.registry.get_schema_layout(type_string, undefined, strategy.current_file_path);

         if (!schema) {
            throw new Error(`schema not found for user type: '${type_string}'`);
         }

         return {
            class_name: metadata_map.class_name,
            schema: schema
         };
      }

      const type_node = new TypeParser(type_string.trim()).parse();
      const canonical_type_string = stringify_type_node(type_node);

      if (type_node.kind === 'identifier') {
         const binary_info = strategy.get_binary_info_for_node(strategy.resolver, type_node, undefined, strategy.current_file_path);

         const is_propgen_handled = !!binary_info;
         const is_distributed_enum = strategy.registry.distributed_enums.has(type_node.name);

         const is_enum = metadata_map
            && 'definition_type' in metadata_map
            ? metadata_map.definition_type === 'enum'
            : false;

         const is_abstract = metadata_map
            && 'is_abstract' in metadata_map
            ? metadata_map.is_abstract
            : false;

         const is_interface = metadata_map
            && 'definition_type' in metadata_map
            ? metadata_map.definition_type === 'interface'
            : false;

         if (
            !is_propgen_handled
            && !is_distributed_enum
            && !is_enum
            && !is_abstract
            && !is_interface
         ) {
            if (metadata_map) {
               const validation_mode = metadata_map.validation ?? 'strict';

               if (validation_mode === 'strict') {
                  throw new CodegenError(`type '${type_string}' is not a @Reflectable() struct. binary layout cannot be guaranteed for this type. (if this is intentional, set validation to 'loose' in the @Reflectable decorator of the parent class)`, strategy.current_file_path || 'unknown');
               }
            }

            strategy.file_local_imports.add('PointerView');

            return {
               class_name: 'PointerView',
               schema: {
                  class_name: 'PointerView',
                  total_size: 4,
                  alignment: 4,
                  properties: [],
                  has_dynamic_data: false
               }
            };
         }
      }

      const user_type_map = strategy.get_user_type_name_map_for_sanitization(canonical_type_string);

      let deterministic_class_name = `___intr_View_${sanitize_type_for_name(canonical_type_string, user_type_map)}`;

      if (options?.use_deep_equality) {
         deterministic_class_name += '_deep';
      }

      const existing_view = strategy.registry.generated_internal_views.get(deterministic_class_name);

      if (existing_view) {
         const existing_layout = strategy.registry.layouts.get('__generated__')!.get(deterministic_class_name);

         if (!existing_layout) {
            throw new Error(`internal view '${deterministic_class_name}' was generated but its layout was not cached`);
         }

         strategy.z_$add_internal_imports_recursively(deterministic_class_name);

         return {
            class_name: deterministic_class_name,
            schema: existing_layout
         };
      }

      const propgen = strategy.propgens.find(p => p.can_handle_as_standalone?.(type_node));

      if (!propgen?.generate_standalone_view_class) {
         const resolved = strategy.resolver.resolve(type_string, false, undefined, strategy.current_file_path);

         return {
            class_name: resolved.canonical_string,
            schema: {
               class_name: resolved.canonical_string,
               total_size: resolved.binary_type_info.size,
               alignment: resolved.binary_type_info.alignment,
               has_dynamic_data: resolved.binary_type_info.has_dynamic_data ?? false,
               properties: []
            }
         };
      }

      const original_origin = strategy.current_file_origin;

      try {
         strategy.current_file_origin = FileOrigin.Generated;

         const { code, imports, schema, internal_dependencies } = propgen.generate_standalone_view_class(
            strategy,
            type_node,
            deterministic_class_name,
            options
         );

         const structured_imports = new Set<TypeIdentifier>();

         for (const imp of imports) {
            if (strategy.get_import_map().has(imp)) {
               structured_imports.add({
                  name: imp,
                  file_path: ''
               });
            } else {
               const resolved_id = strategy.registry.resolve_canonical_identifier(imp, strategy.current_file_path || '');

               structured_imports.add(resolved_id);
            }
         }

         strategy.registry.generated_internal_views.set(deterministic_class_name, { code, imports: structured_imports, internal_dependencies });

         if (!strategy.registry.layouts.has('__generated__')) {
            strategy.registry.layouts.set('__generated__', new Map());
         }

         strategy.registry.layouts.get('__generated__')!.set(deterministic_class_name, schema);

         strategy.z_$add_internal_imports_recursively(deterministic_class_name);

         return {
            class_name: deterministic_class_name,
            schema
         };
      } finally {
         strategy.current_file_origin = original_origin;
      }
   } finally {
      if (context_path) {
         strategy.current_file_path = original_file_path;
      }
   }
}

/** internal helper to trace view dependencies for import generation */
export function add_internal_imports_recursively(
   strategy: CodegenStrategyBase,
   //
   view_name: string
) {
   if (!strategy.current_file_internal_imports) {
      return;
   }

   const visited = new Set<string>();
   const queue = [view_name];

   visited.add(view_name);

   while (queue.length > 0) {
      const current_view = queue.shift()!;

      if (current_view.startsWith('___intr_View_')) {
         strategy.current_file_internal_imports.add(current_view);
      }

      const view_info = strategy.registry.generated_internal_views.get(current_view);

      if (view_info?.internal_dependencies) {
         for (const dep of view_info.internal_dependencies) {
            if (!visited.has(dep)) {
               visited.add(dep);
               queue.push(dep);
            }
         }
      }
   }
}