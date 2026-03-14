'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict/src/ecs/systems/resolve_alias.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { IWorld } from '@eldritch-engine/ecs-core/types/world';
import { System } from '@eldritch-engine/ecs-core/types/system';
import type { Res, Query, Added } from '@eldritch-engine/ecs-core/types/markers';

import { ComponentName } from '@self/ecs/components/name';

import { ComponentMatchedCommand } from '@self/ecs/components/runtime/matched_command';
import { ComponentCompiledCommand } from '@self/ecs/components/runtime/compiled_command';
import { ComponentResolvedAliasData } from '@self/ecs/components/runtime/resolved_alias_data';

import { FeedbackLevel, ResourceCommandFeedback } from '@self/ecs/resources/command_feedback';
import { get_argument_entity_path } from '@self/ecs/compile_command_helper';

export class SystemResolveAlias extends System {
   override order = -90;

   async update(
      world: IWorld,
      //
      matched_entities: Query<ComponentMatchedCommand, [Added<ComponentMatchedCommand>]>,
      //
      feedback: Res<ResourceCommandFeedback>
   ) {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      for (const [transient_id, [matched_comp]] of matched_entities) {
         const resolved_data = world.component_get(matched_comp.target_entity_id, ComponentResolvedAliasData);

         if (!resolved_data) {
            continue;
         }

         const target_command = world.component_get(resolved_data.target_entity_id, ComponentCompiledCommand);

         if (!target_command) {
            logger.error(`alias target missing compilation data for entity '${resolved_data.target_entity_id}'`);

            feedback.queue.push({
               recipient_entity_id: matched_comp.sender_entity_id,
               message: `alias configuration is invalid`,
               level: FeedbackLevel.Error,
            });

            await world.entity_delete_direct(transient_id);

            continue;
         }

         const native_alias_args = [...matched_comp.remaining_args];
         const native_final_args: string[] = [];

         let success = true;

         const target_arg_nodes = get_argument_entity_path(world, resolved_data.target_entity_id);

         for (const node_id of target_arg_nodes) {
            const target_arg_name = world.component_get(node_id, ComponentName)!.value;

            if (resolved_data.literal_values.has(target_arg_name)) {
               native_final_args.push(String(resolved_data.literal_values.get(target_arg_name)));
            } else {
               let alias_arg_name: string | undefined;

               for (const [alias_name, target_name] of resolved_data.argument_map.entries()) {
                  if (target_name === target_arg_name) {
                     alias_arg_name = alias_name;

                     break;
                  }
               }

               if (
                  alias_arg_name
                  && native_alias_args.length > 0
               ) {
                  native_final_args.push(native_alias_args.shift()!);
               } else {
                  success = false;

                  logger.warn(`alias resolution failed: unmapped or missing arg for '${target_arg_name}'`);

                  break;
               }
            }
         }

         if (success) {
            matched_comp.target_entity_id = resolved_data.target_entity_id;

            matched_comp.remaining_args.clear();
            for (const arg of native_final_args) {
               matched_comp.remaining_args.push(arg);
            }

            logger.trace(`resolved alias: target set to '${matched_comp.target_entity_id}', args synced`);
         } else {
            feedback.queue.push({
               recipient_entity_id: matched_comp.sender_entity_id,
               message: 'invalid arguments for alias command',
               level: FeedbackLevel.Error,
            });

            await world.entity_delete_direct(transient_id);
         }
      }
   }
}