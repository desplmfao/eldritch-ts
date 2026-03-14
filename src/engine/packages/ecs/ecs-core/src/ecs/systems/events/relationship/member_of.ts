'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/ecs/systems/events/relationship/member_of.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { IWorld } from '@self/types/world';
import { System } from '@self/types/system';
import type { EventReader, Res } from '@self/types/markers';

import { ComponentMemberOf } from '@self/ecs/components/grouping/member_of';
import { ComponentGroupMembers } from '@self/ecs/components/grouping/group_members';

import { ResourceRelationshipRegistry } from '@self/ecs/resources/relationship';

import {
   ResourceComponentLastWriteTick,
   ResourceWorldTick
} from '@self/ecs/resources/core';

import {
   relationship_get_metadata,
   update_new_target_on_relationship_added,
   update_target_on_relationship_removed,
   type RelationshipHandlerContext
} from '@self/operations/relationship';

import { EventComponentAdded, EventComponentRemoved } from '@self/ecs/events/core_events';

export class SystemRelationshipMemberOfAdded extends System {
   async update(
      world: IWorld,
      //
      events: EventReader<EventComponentAdded>,
      //
      relationship_registry: Res<ResourceRelationshipRegistry>,
      //
      component_last_write_tick: Res<ResourceComponentLastWriteTick>,
      //
      world_tick: Res<ResourceWorldTick>
   ): Promise<void> {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      for (const event of events) {
         if (event.component?.constructor !== ComponentMemberOf) {
            continue;
         }

         const source_entity_id = event.entity_id;
         const added_component = event.component as ComponentMemberOf;
         const old_relationship_state = event.overwritten_component as ComponentMemberOf | undefined;

         const metadata = relationship_get_metadata(relationship_registry, ComponentMemberOf);

         if (!metadata) {
            logger.warn(`entity '${source_entity_id}': handling add for ${ComponentMemberOf.name}, but no metadata found`);

            continue;
         }

         if (metadata.target_type !== ComponentGroupMembers.name) {
            logger.warn(`entity '${source_entity_id}': ${ComponentMemberOf.name} metadata target type mismatch`);

            continue;
         }

         const handler_context: RelationshipHandlerContext = {
            world,
            resources: {
               component_last_write_tick,
               world_tick
            },
            metadata,
            TargetComponentConstructor: ComponentGroupMembers
         };

         if (
            old_relationship_state
            && old_relationship_state.target_entity_id !== added_component.target_entity_id
         ) {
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
            old_relationship_state?.target_entity_id
         );
      }
   }
}

export class SystemRelationshipMemberOfRemoved extends System {
   async update(
      world: IWorld,
      //
      events: EventReader<EventComponentRemoved>,
      //
      relationship_registry: Res<ResourceRelationshipRegistry>,
      //
      component_last_write_tick: Res<ResourceComponentLastWriteTick>,
      //
      world_tick: Res<ResourceWorldTick>
   ): Promise<void> {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      for (const event of events) {
         if (event.is_overwrite) {
            continue;
         }

         if (event.component?.constructor !== ComponentMemberOf) {
            continue;
         }

         const source_entity_id = event.entity_id;
         const removed_component = event.component as ComponentMemberOf;

         const metadata = relationship_get_metadata(relationship_registry, ComponentMemberOf);

         if (!metadata) {
            logger.warn(`entity '${source_entity_id}': handling remove for ${ComponentMemberOf.name}, but no metadata found`);

            continue;
         }

         if (metadata.target_type !== ComponentGroupMembers.name) {
            logger.warn(`entity '${source_entity_id}': ${ComponentMemberOf.name} metadata target type mismatch`);

            continue;
         }

         const handler_context: RelationshipHandlerContext = {
            world,
            resources: {
               component_last_write_tick,
               world_tick
            },
            metadata,
            TargetComponentConstructor: ComponentGroupMembers
         };

         await update_target_on_relationship_removed(
            handler_context,
            source_entity_id,
            removed_component
         );
      }
   }
}