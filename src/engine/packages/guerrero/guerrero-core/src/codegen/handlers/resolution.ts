'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/codegen/handlers/resolution.ts
 */

import { default as path } from 'node:path';

import { FileOrigin } from '@eldritch-engine/type-utils/builder/origin';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import type { CodegenStrategyBase } from '@self/codegen/factory';

import { sanitize_type_for_name } from '@self/utils/schema';
import { TypeParser } from '@self/layout/parser';

/** generates a consistent, unique alias for a user-defined type when referenced from an internally generated view */
export function get_alias_for_user_type(
   strategy: CodegenStrategyBase,
   //
   type_name: string,
   context_path?: string
): string | undefined {
   const effective_context = context_path
      ?? strategy.current_file_path;

   if (!effective_context) {
      return;
   }

   const metadata = strategy.registry.get_class_metadata(type_name, undefined, effective_context);

   if (!metadata) {
      return;
   }

   const unique_cache_key = `${metadata.file_path}::${metadata.class_name}`;

   if (strategy.alias_cache.has(unique_cache_key)) {
      return strategy.alias_cache.get(unique_cache_key)!;
   }

   if (
      metadata.origin === FileOrigin.User
      || metadata.is_reflectable
   ) {
      const actual_name = metadata.class_name;

      const normalized_root = strategy.project_root_path.split(path.sep).join('/');
      const normalized_file_path = metadata.file_path.split(path.sep).join('/');

      const relative_path = path.relative(normalized_root, normalized_file_path).split(path.sep).join('/');
      const sanitized_path_part = relative_path.replace(/\.ts$/, '');

      const alias = `${sanitize_type_for_name(sanitized_path_part)}_${actual_name}`;

      strategy.alias_cache.set(unique_cache_key, alias);

      return alias;
   }

   return;
}

/** gets the appropriate type name to use in generated code, handling aliases for internal views */
export function get_type_name_for_codegen(
   strategy: CodegenStrategyBase,
   //
   type_name: string,
   context_path?: string
): string {
   const effective_context = context_path
      ?? strategy.current_file_path;

   const metadata = strategy.registry.get_class_metadata(type_name, undefined, effective_context);

   if (!metadata) {
      return type_name;
   }

   if (
      metadata.alias_for
      && metadata.alias_mode !== 'extend'
   ) {
      return strategy.get_or_generate_view_and_schema_for_type(metadata.alias_for, effective_context).class_name;
   }

   if (
      strategy.transformation_context_path
      && metadata.file_path === strategy.transformation_context_path
   ) {
      return metadata.class_name;
   }

   if (
      strategy.current_file_origin !== FileOrigin.Generated
      && effective_context
   ) {
      const local_name = strategy.registry.find_local_name_for_type(metadata.class_name, metadata.file_path, effective_context);

      if (local_name) {
         return local_name;
      }
   }

   let alias_target = effective_context
      ? strategy.registry.get_type_alias_target(type_name, effective_context)
      : undefined;

   let alias_context_path = effective_context;

   if (
      !alias_target
      && effective_context
   ) {
      const resolved_id = strategy.registry.resolve_canonical_identifier(type_name, effective_context);

      if (
         resolved_id
         && resolved_id.file_path !== effective_context
      ) {
         alias_target = strategy.registry.get_type_alias_target(resolved_id.name, resolved_id.file_path);

         if (alias_target) {
            alias_context_path = resolved_id.file_path;
         }
      }
   }

   if (alias_target === type_name) {
      alias_target = undefined;
   }

   if (
      alias_target
      && metadata?.alias_mode !== 'extend'
   ) {
      return strategy.get_or_generate_view_and_schema_for_type(alias_target, alias_context_path).class_name;
   }

   const type_origin = strategy.registry.get_type_origin(type_name, undefined, effective_context);

   if (
      type_origin === FileOrigin.User
      || type_origin === FileOrigin.Engine
   ) {
      const alias = strategy.get_alias_for_user_type(type_name, effective_context);

      if (alias) {
         return alias;
      }
   }

   return metadata.class_name;
}

/** resolves a type alias to its final target type string */
export function resolve_fully_qualified_type(
   strategy: CodegenStrategyBase,
   //
   type_string: string,
   context_path?: string
): string {
   let current = type_string;

   const visited = new Set<string>();

   let effective_context = context_path
      ?? strategy.current_file_path;

   while (true) {
      if (visited.has(current)) {
         break;
      }

      visited.add(current);

      const resolved_id = strategy.registry.resolve_canonical_identifier(current, effective_context!);
      const target = strategy.registry.get_type_alias_target(resolved_id.name, resolved_id.file_path);

      if (target) {
         const meta = strategy.registry.get_class_metadata(resolved_id.name, resolved_id.file_path);

         if (meta?.alias_mode === 'extend') {
            break;
         }

         current = target;
         effective_context = resolved_id.file_path;

         continue;
      }

      break;
   }

   return current;
}

/** constructs a map of user-defined type names to their sanitized aliases for a given type string */
export function get_user_type_name_map_for_sanitization(
   strategy: CodegenStrategyBase,
   //
   type_string: string
): Map<string, string> {
   const user_type_map = new Map<string, string>();
   const type_node = new TypeParser(type_string).parse();

   const visitor = (node: TypeNode) => {
      if (!node) {
         return;
      }

      switch (node.kind) {
         case 'identifier': {
            const resolved = strategy.registry.resolve_canonical_identifier(node.name, strategy.current_file_path || '');
            const origin = strategy.registry.get_type_origin(resolved.name, resolved.file_path);

            if (
               origin === FileOrigin.User
               && resolved.name
            ) {
               const alias = strategy.get_alias_for_user_type(resolved.name, resolved.file_path);

               if (alias) {
                  user_type_map.set(node.name, alias);
               }
            }

            break;
         }

         case 'array': {
            visitor(node.element_type);

            break;
         }

         case 'tuple': {
            for (const element_type of node.element_types) {
               visitor(element_type);
            }

            break;
         }

         case 'generic': {
            for (const arg of node.type_arguments) {
               visitor(arg);
            }

            break;
         }

         case 'union': {
            for (const variant of node.variants) {
               visitor(variant);
            }

            break;
         }
      }
   };

   visitor(type_node);

   return user_type_map;
}