'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/codegen/builder_middleware.ts
 */

import { default as path } from 'node:path';

import type * as swc from '@swc/core/index';

import type { IBuilderMiddleware } from '@eldritch-engine/type-utils/builder/middleware';
import type { IBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';
import type { ImportInfo } from '@eldritch-engine/type-utils/tddi/index';

const STATE_FUNCTIONS = new Set([
   'state_in',
   //
   'state_just_entered',
   'state_just_exited',
   //
   'state_set_defer',
   'state_set_direct'
]);

const ECS_CORE_PKG_NAME = '@eldritch-engine/ecs-core';

export class StateMachineMiddleware implements IBuilderMiddleware {
   on_analyze_call_expression(
      node: swc.CallExpression,
      registry: IBuildTimeRegistry,
      current_file_path: string,
      imports: Map<string, ImportInfo>
   ): void {
      let target_name = '';
      let is_valid_target = false;

      if (node.callee.type === 'Identifier') {
         target_name = node.callee.value;

         if (STATE_FUNCTIONS.has(target_name)) {
            if (this.z_$is_identifier_from_ecs_core(target_name, imports, registry)) {
               is_valid_target = true;
            }
         }
      }

      else if (
         node.callee.type === 'MemberExpression'
         && node.callee.property.type === 'Identifier'
      ) {
         target_name = node.callee.property.value;

         if (STATE_FUNCTIONS.has(target_name)) {
            is_valid_target = true;
         }
      }

      if (is_valid_target) {
         for (const arg of node.arguments) {
            this.z_$process_arg(arg.expression, registry, current_file_path, imports);
         }
      }
   }

   z_$is_identifier_from_ecs_core(
      identifier: string,
      imports: Map<string, ImportInfo>,
      registry: IBuildTimeRegistry
   ): boolean {
      const import_info = imports.get(identifier);

      if (import_info) {
         if (import_info.source_path.startsWith(ECS_CORE_PKG_NAME)) {
            return true;
         }

         if (import_info.resolved_source_path) {
            const ecs_root = registry.package_paths_map.get(ECS_CORE_PKG_NAME);

            if (
               ecs_root
               && import_info.resolved_source_path.startsWith(ecs_root)
            ) {
               return true;
            }
         }
      }

      return false;
   }

   z_$process_arg(
      expression: swc.Expression,
      registry: IBuildTimeRegistry,
      current_file_path: string,
      imports: Map<string, ImportInfo>
   ): void {
      if (
         expression.type === 'MemberExpression'
         && expression.object.type === 'Identifier'
         && expression.property.type === 'Identifier'
      ) {
         const enum_name = expression.object.value;
         const member_name = expression.property.value;

         const resolved = registry.resolve_canonical_identifier(enum_name, current_file_path);

         if (resolved.file_path) {
            const aggregator = 'GeneratedStates';

            registry.mark_enum_as_distributed(resolved.file_path, resolved.name, aggregator);

            const relative_path = path.relative(registry.project_root_path, resolved.file_path);
            const sanitized_path = relative_path.replace(/[^a-zA-Z0-9_]/g, '_');
            const canonical_key = `${sanitized_path}__${resolved.name}__${member_name}`;

            registry.register_distributed_enum_member(aggregator, canonical_key);
         }
      }
   }
}

export const MIDDLEWARE = [
   new StateMachineMiddleware()
];