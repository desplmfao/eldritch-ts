'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/ecs/systems/events/relationship/child_of.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { IWorld } from '@self/types/world';
import { System } from '@self/types/system';
import type { EventReader, EventWriter, Res } from '@self/types/markers';

import { ComponentChildOf } from '@self/ecs/components/relationship/child_of';
import { ComponentChildren } from '@self/ecs/components/relationship/children';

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

import {
   EventComponentAdded,
   EventComponentRemoved,
   EventEntityChildAdded,
   EventEntityChildRemoved,
   EventEntityParentSet
} from '@self/ecs/events/core_events';

export class SystemRelationshipChildOfAdded extends System {
   async update(
      world: IWorld,
      //
      events: EventReader<EventComponentAdded>,
      //
      relationship_registry: Res<ResourceRelationshipRegistry>,
      //
      component_last_write_tick: Res<ResourceComponentLastWriteTick>,
      //
      world_tick: Res<ResourceWorldTick>,
      //
      writer_child_added: EventWriter<EventEntityChildAdded>,
      writer_child_removed: EventWriter<EventEntityChildRemoved>,
      writer_parent_set: EventWriter<EventEntityParentSet>
   ): Promise<void> {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      for (const event of events) {
         if (event.component?.constructor !== ComponentChildOf) {
            continue;
         }

         const source_entity_id = event.entity_id;
         const added_component = event.component as ComponentChildOf;
         const old_relationship_state = event.overwritten_component as ComponentChildOf | undefined;

         const metadata = relationship_get_metadata(relationship_registry, ComponentChildOf);

         if (!metadata) {
            logger.warn(`entity '${source_entity_id}': handling add for ${ComponentChildOf.name}, but no metadata found`);

            continue;
         }

         if (metadata.target_type !== ComponentChildren.name) {
            logger.warn(`entity '${source_entity_id}': ${ComponentChildOf.name} metadata target type mismatch`);

            continue;
         }

         const handler_context: RelationshipHandlerContext = {
            world,
            resources: {
               component_last_write_tick,
               world_tick
            },
            metadata,
            TargetComponentConstructor: ComponentChildren,
            writer_source_added: writer_child_added,
            writer_source_removed: writer_child_removed,
            writer_relationship_set: writer_parent_set
         };

         if (
            old_relationship_state
            && old_relationship_state.target_entity_id !== added_component.target_entity_id
         ) {
            await update_target_on_relationship_removed(
               handler_context,
               source_entity_id,
               old_relationship_state,
               /* is_overwrite */true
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

export class SystemRelationshipChildOfRemoved extends System {
   async update(
      world: IWorld,
      //
      events: EventReader<EventComponentRemoved>,
      //
      relationship_registry: Res<ResourceRelationshipRegistry>,
      //
      component_last_write_tick: Res<ResourceComponentLastWriteTick>,
      //
      world_tick: Res<ResourceWorldTick>,
      //
      writer_child_removed: EventWriter<EventEntityChildRemoved>,
      writer_parent_set: EventWriter<EventEntityParentSet>
   ): Promise<void> {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      for (const event of events) {
         if (event.is_overwrite) {
            continue;
         }

         if (event.component?.constructor !== ComponentChildOf) {
            continue;
         }

         const source_entity_id = event.entity_id;
         const removed_component = event.component as ComponentChildOf;

         const metadata = relationship_get_metadata(relationship_registry, ComponentChildOf);

         if (!metadata) {
            logger.warn(`entity '${source_entity_id}': handling remove for ${ComponentChildOf.name}, but no metadata found`);

            continue;
         }

         if (metadata.target_type !== ComponentChildren.name) {
            logger.warn(`entity '${source_entity_id}': ${ComponentChildOf.name} metadata target type mismatch`);

            continue;
         }

         const handler_context: RelationshipHandlerContext = {
            world,
            resources: {
               component_last_write_tick,
               world_tick
            },
            metadata,
            TargetComponentConstructor: ComponentChildren,
            writer_source_removed: writer_child_removed,
            writer_relationship_set: writer_parent_set
         };

         await update_target_on_relationship_removed(
            handler_context,
            source_entity_id,
            removed_component
         );
      }
   }
}