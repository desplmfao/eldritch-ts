'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/operations/relationship.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { IWorld } from '@self/types/world';
import type { IEventWriter } from '@self/types/world_storage_backend';
import { entity_id_none, type EntityId } from '@self/types/entity';
import type { RelationshipBase, RelationshipTargetBase, RelationshipMetadata } from '@self/types/relationship';
import { type ComponentConstructor, MAX_COMPONENT_TYPES } from '@self/types/component';

import type { ResourceRelationshipRegistry } from '@self/ecs/resources/relationship';

import type {
   ResourceComponentLastWriteTick,
   ResourceWorldTick
} from '@self/ecs/resources/core';

import type {
   EventEntityChildAdded,
   EventEntityChildRemoved,
   EventEntityParentSet
} from '@self/ecs/events/core_events';

import { get_component_id } from '@self/registries';

/**
 * registers a relationship type and its corresponding target type
 *
 * @param relationship_ctor the constructor of the Relationship component
 * @param target_ctor the constructor of the RelationshipTarget component
 *
 * @param linked_spawn whether deleting the target entity should delete the source entities
 */
export function relationship_register(
   relationship_registry: ResourceRelationshipRegistry,
   //
   relationship_ctor: ComponentConstructor,
   target_ctor: ComponentConstructor,
   //
   options: {
      linked_spawn: boolean;
   }
): void {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   const relationship_id = get_component_id(relationship_ctor);
   const target_id = get_component_id(target_ctor);

   const metadata: RelationshipMetadata = {
      relationship_type: relationship_ctor.name,
      target_type: target_ctor.name,
      linked_spawn: options.linked_spawn
   };

   relationship_registry.by_relationship_type ??= new Map();
   relationship_registry.by_target_type ??= new Map();

   if (relationship_registry.by_relationship_type.has(relationship_id)) {
      logger.warn(`overwriting registration for relationship type: ${relationship_ctor.name} (id: ${relationship_id})`);
   }

   if (relationship_registry.by_target_type.has(target_id)) {
      logger.warn(`overwriting registration for target type: ${target_ctor.name} (id: ${target_id})`);
   }

   relationship_registry.by_relationship_type.set(relationship_id, metadata);
   relationship_registry.by_target_type.set(target_id, metadata);

   logger.trace(`registered relationship: ${relationship_ctor.name} <=> ${target_ctor.name} (linked_spawn: ${options.linked_spawn})`);
}

/** gets the metadata associated with a Relationship component type */
export function relationship_get_metadata(
   relationship_registry: ResourceRelationshipRegistry,
   //
   relationship_ctor: ComponentConstructor
): RelationshipMetadata | undefined {
   const id = get_component_id(relationship_ctor);

   return relationship_registry.by_relationship_type?.get(id);
}

/** gets the metadata associated with a RelationshipTarget component type */
export function relationship_get_metadata_by_target(
   relationship_registry: ResourceRelationshipRegistry,
   //
   target_ctor: ComponentConstructor
): RelationshipMetadata | undefined {
   const id = get_component_id(target_ctor);

   return relationship_registry.by_target_type?.get(id);
}

/** checks if a component constructor is a registered Relationship type */
export function relationship_is_type(
   relationship_registry: ResourceRelationshipRegistry,
   //
   ctor: ComponentConstructor
) {
   const id = get_component_id(ctor);

   return relationship_registry.by_relationship_type?.has(id) ?? false;
}

/** checks if a component constructor is a registered RelationshipTarget type */
export function relationship_is_target_type(
   relationship_registry: ResourceRelationshipRegistry,
   //
   ctor: ComponentConstructor
) {
   const id = get_component_id(ctor);

   return relationship_registry.by_target_type?.has(id) ?? false;
}

export interface RelationshipEventProcessingResources {
   component_last_write_tick: ResourceComponentLastWriteTick;
   world_tick: ResourceWorldTick;
}

export interface RelationshipHandlerContext {
   world: IWorld;
   resources: RelationshipEventProcessingResources;
   metadata: RelationshipMetadata;
   TargetComponentConstructor: ComponentConstructor;
   writer_source_added?: IEventWriter<EventEntityChildAdded>;
   writer_source_removed?: IEventWriter<EventEntityChildRemoved>;
   writer_relationship_set?: IEventWriter<EventEntityParentSet>;
}

/**
 * handles updating the new target entity when a relationship component is added to a source entity
 * 
 * this includes ensuring the target has the corresponding target-side component, adding the source to its list, and triggering notifications
 */
export async function update_new_target_on_relationship_added(
   context: RelationshipHandlerContext,
   source_entity_id: EntityId,
   relationship_component_added: RelationshipBase,
   old_target_id_for_set_event?: EntityId
): Promise<void> {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   const { world, resources, TargetComponentConstructor, writer_source_added, writer_relationship_set } = context;
   const { component_last_write_tick, world_tick } = resources;

   const relationship_component_name = relationship_component_added.constructor.name;
   const current_target_id = relationship_component_added.target_entity_id;
   const target_ctor_id = get_component_id(TargetComponentConstructor);

   if (current_target_id === entity_id_none) {
      return;
   }

   if (!world.entity_is_alive(current_target_id)) {
      if (!world.entity_is_alive(source_entity_id)) {
         return;
      }

      logger.warn(`entity '${source_entity_id}': relationship ${relationship_component_name} points to non-existent/deleted target ${current_target_id}. removing ${relationship_component_name}`);

      await world.component_remove_multiple_direct(source_entity_id, [relationship_component_added.constructor as ComponentConstructor]);

      return;
   }

   let target_side_comp = world.component_get(current_target_id, TargetComponentConstructor) as RelationshipTargetBase;

   if (!target_side_comp) {
      logger.trace(`entity '${current_target_id}': creating new target component ${TargetComponentConstructor.name} due to relationship from ${source_entity_id}`);

      await world.component_add_multiple_direct(
         current_target_id,
         [
            [
               TargetComponentConstructor,
               {}
            ]
         ]
      );

      target_side_comp = world.component_get(current_target_id, TargetComponentConstructor) as RelationshipTargetBase;

      if (!target_side_comp) {
         {
            const message = `entity '${current_target_id}': failed to get ${TargetComponentConstructor.name} even after adding it`;

            logger.critical(message);
            throw new Error(message);
         }
      }
   }

   if (!target_side_comp.source_entities.has(source_entity_id)) {
      target_side_comp.source_entities.add(source_entity_id);

      /// #if IS_SAFETY_ENABLED
      if (target_ctor_id >= MAX_COMPONENT_TYPES) {
         throw new Error(`component id ${target_ctor_id} exceeds MAX_COMPONENT_TYPES`);
      }
      /// #endif

      component_last_write_tick.data[target_ctor_id] = world_tick.data;

      logger.trace(`entity '${current_target_id}': added source ${source_entity_id} to ${TargetComponentConstructor.name}. new count: ${target_side_comp.source_entities.size}`);

      writer_source_added?.send({
         parent_id: current_target_id,
         child_id: source_entity_id
      });

      writer_relationship_set?.send({
         child_id: source_entity_id,
         new_parent_id: current_target_id,
         old_parent_id: old_target_id_for_set_event
      });
   } else {
      logger.trace(`entity '${current_target_id}': source ${source_entity_id} already in ${TargetComponentConstructor.name}`);

      if (old_target_id_for_set_event != null) {
         writer_relationship_set?.send({
            child_id: source_entity_id,
            new_parent_id: current_target_id,
            old_parent_id: old_target_id_for_set_event
         });
      }
   }
}

/**
 * handles updating the (former) target entity when a relationship component is removed from a source entity
 * 
 * this includes removing the source from the target-side component's list, potentially removing the target-side component if its list becomes empty, and triggering notifications
 */
export async function update_target_on_relationship_removed(
   context: RelationshipHandlerContext,
   source_entity_id: EntityId,
   relationship_component_removed: RelationshipBase,
   is_overwrite: boolean = false
): Promise<void> {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   const { world, resources, TargetComponentConstructor, writer_source_removed, writer_relationship_set } = context;
   const { component_last_write_tick, world_tick } = resources;

   const relationship_component_name = relationship_component_removed.constructor.name;
   const former_target_id = relationship_component_removed.target_entity_id;
   const target_ctor_id = get_component_id(TargetComponentConstructor);

   if (former_target_id === entity_id_none) {
      return;
   }

   const should_notify_set_event = !is_overwrite
      && world.entity_is_alive(source_entity_id);

   if (!world.entity_is_alive(former_target_id)) {
      logger.trace(`entity '${source_entity_id}': target ${former_target_id} for removed ${relationship_component_name} no longer exists`);

      if (should_notify_set_event) {
         writer_relationship_set?.send({
            child_id: source_entity_id,
            new_parent_id: undefined,
            old_parent_id: former_target_id
         });
      }

      return;
   }

   const target_side_comp = world.component_get(former_target_id, TargetComponentConstructor) as RelationshipTargetBase;

   if (
      target_side_comp
      && target_side_comp.source_entities.has(source_entity_id)
   ) {
      target_side_comp.source_entities.delete(source_entity_id);

      /// #if IS_SAFETY_ENABLED
      if (target_ctor_id >= MAX_COMPONENT_TYPES) {
         throw new Error(`component id ${target_ctor_id} exceeds MAX_COMPONENT_TYPES`);
      }
      /// #endif

      component_last_write_tick.data[target_ctor_id] = world_tick.data;

      logger.trace(`entity '${former_target_id}': removed source ${source_entity_id} from ${TargetComponentConstructor.name}. remaining: ${target_side_comp.source_entities.size}`);

      writer_source_removed?.send({
         parent_id: former_target_id,
         child_id: source_entity_id
      });

      if (should_notify_set_event) {
         writer_relationship_set?.send({
            child_id: source_entity_id,
            new_parent_id: undefined,
            old_parent_id: former_target_id
         });
      }

      if (target_side_comp.source_entities.size === 0) {
         logger.trace(`entity '${former_target_id}': ${TargetComponentConstructor.name} is empty, removing`);

         await world.component_remove_multiple_direct(former_target_id, [TargetComponentConstructor]);
      }
   } else if (should_notify_set_event) {
      if (target_side_comp) {
         logger.trace(`entity '${former_target_id}': source ${source_entity_id} not found in ${TargetComponentConstructor.name}`);
      } else {
         logger.trace(`entity '${former_target_id}': ${TargetComponentConstructor.name} not found during removal of ${relationship_component_name} from ${source_entity_id}`);
      }

      writer_relationship_set?.send({
         child_id: source_entity_id,
         new_parent_id: undefined,
         old_parent_id: former_target_id
      });
   }
}