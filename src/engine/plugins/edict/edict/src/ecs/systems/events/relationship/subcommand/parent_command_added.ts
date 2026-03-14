'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict/src/ecs/systems/events/relationship/subcommand/parent_command_added.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { IWorld } from '@eldritch-engine/ecs-core/types/world';
import { System } from '@eldritch-engine/ecs-core/types/system';
import type { EntityId } from '@eldritch-engine/ecs-core/types/entity';
import type { Res, EventReader } from '@eldritch-engine/ecs-core/types/markers';

import { ResourceRelationshipRegistry } from '@eldritch-engine/ecs-core/ecs/resources/relationship';

import { ComponentParentCommand } from '@self/ecs/components/relationship/subcommand/parent_command';
import { ComponentSubcommands } from '@self/ecs/components/relationship/subcommand/subcommands';

import { ResourceRecompileQueue } from '@self/ecs/resources/recompile_queue';

import {
   ResourceComponentLastWriteTick,
   ResourceWorldTick
} from '@eldritch-engine/ecs-core/ecs/resources/core';

import { EventComponentAdded } from '@eldritch-engine/ecs-core/ecs/events/core_events';

import {
   relationship_get_metadata,
   update_target_on_relationship_removed,
   update_new_target_on_relationship_added,
   type RelationshipHandlerContext
} from '@eldritch-engine/ecs-core/operations/relationship';

export class SystemRelationshipParentCommandAdded extends System {
   async update(
      world: IWorld,
      //
      events: EventReader<EventComponentAdded>,
      //
      component_last_write_tick: Res<ResourceComponentLastWriteTick>,
      world_tick: Res<ResourceWorldTick>,
      //
      relationship_registry: Res<ResourceRelationshipRegistry>,
      //
      recompile_queue: Res<ResourceRecompileQueue>
   ): Promise<void> {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      for (const event of events) {
         if (event.component.constructor !== ComponentParentCommand) {
            continue;
         }

         const source_entity_id = event.entity_id;
         const added_component = event.component as ComponentParentCommand;
         const old_relationship_state = event.overwritten_component as ComponentParentCommand | undefined;

         const metadata = relationship_get_metadata(relationship_registry, ComponentParentCommand);

         if (!metadata) {
            logger.warn(`entity '${source_entity_id}': handling add for '${ComponentParentCommand.name}', but no metadata found`);

            continue;
         }

         if (metadata.target_type !== ComponentSubcommands.name) {
            logger.warn(`entity '${source_entity_id}': '${ComponentParentCommand.name}' metadata target type mismatch. expected '${ComponentSubcommands.name}', got '${metadata.target_type}'`);

            continue;
         }

         const handler_context: RelationshipHandlerContext = {
            world,
            resources: {
               component_last_write_tick,
               world_tick
            },
            metadata,
            TargetComponentConstructor: ComponentSubcommands
         };

         let old_parent_id: EntityId | undefined;

         if (
            old_relationship_state
            && old_relationship_state.target_entity_id !== added_component.target_entity_id
         ) {
            old_parent_id = old_relationship_state.target_entity_id;

            await update_target_on_relationship_removed(
               handler_context,
               source_entity_id,
               old_relationship_state,
               true
            );
         }

         await update_new_target_on_relationship_added(
            handler_context,
            source_entity_id,
            added_component,
            old_parent_id
         );

         if (
            old_parent_id
            && world.entity_is_alive(old_parent_id)
         ) {
            recompile_queue.entities.add(old_parent_id);
         }

         const new_parent_id = added_component.target_entity_id;

         if (world.entity_is_alive(new_parent_id)) {
            recompile_queue.entities.add(new_parent_id);
         }
      }
   }
}