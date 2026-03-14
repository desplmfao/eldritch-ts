'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/backends/ecs-storage-backend-archetype/src/operations/entity.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';
import type { IGuerreroSparseSet } from '@eldritch-engine/type-utils/guerrero/interfaces';

import type { IWorld } from '@eldritch-engine/ecs-core/types/world';
import type { IEventWriter, IViewOptions } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import { type EntityId, type EntitySpawnDefinition, entity_id_create, entity_index } from '@eldritch-engine/ecs-core/types/entity';
import { MAX_COMPONENT_TYPES, type Component, type ComponentDefinition, type ComponentConstructor } from '@eldritch-engine/ecs-core/types/component';
import { RelationshipTargetBase } from '@eldritch-engine/ecs-core/types/relationship';
import { flatten_bundle } from '@eldritch-engine/ecs-core/types/bundle';

import { get_component_id } from '@eldritch-engine/ecs-core/registries';

import type { ResourceReactiveRegistry } from '@eldritch-engine/ecs-core/ecs/resources/reactivity';
import type { ResourceRelationshipRegistry } from '@eldritch-engine/ecs-core/ecs/resources/relationship';
import type { ResourceCommandBuffer } from '@eldritch-engine/ecs-core/ecs/resources/command_buffer';
import type { ResourceEntityAllocator } from '@eldritch-engine/ecs-core/ecs/resources/entity_allocator';

import {
   ResourceComponentEntities,
   ResourceComponentLastWriteTick,
   ResourceEntitiesDeleted,
   ResourceWorldTick,
} from '@eldritch-engine/ecs-core/ecs/resources/core';

import {
   EventEntityCreated,
   EventEntityDeleted,
   EventComponentRemoved,
   EventComponentAdded,
   EventEntityChildAdded,
   EventEntityChildRemoved,
   EventEntityParentSet
} from '@eldritch-engine/ecs-core/ecs/events/core_events';

import { ComponentChildOf } from '@eldritch-engine/ecs-core/ecs/components/relationship/child_of';
import { ComponentChildren } from '@eldritch-engine/ecs-core/ecs/components/relationship/children';

import { reactivity_get_or_create_bitset } from '@eldritch-engine/ecs-core/operations/reactivity';
import { relationship_get_metadata_by_target } from '@eldritch-engine/ecs-core/operations/relationship';

import { archetype_find_or_create_from_sorted, archetype_add_entity_to, archetype_remove_entity_from } from '@self/operations/archetype';

import type { ResourceArchetypeMap } from '@self/ecs/resources/archetype';
import { ResourceEntityTimeline } from '@self/ecs/resources/entity_timeline';
import type { ResourceQueryCache } from '@self/ecs/resources/query_cache';
import { component_construct } from '@self/operations/component';

import { resolve_query_context, get_or_compile_query_function } from '@self/operations/query/resolution';
import { EntityBatchIterator } from '@self/operations/query/iterator';
import { QueryMode, QueryTarget, ASYNC_YIELD_BATCH_SIZE } from '@self/operations/query/types';

import { MAX_ENTITIES } from '@self/constants';

/** @internal */
export const SCRATCH_REMOVED_COMPONENTS = new Map<number, Component>();

/** @internal */
export const SCRATCH_SPAWN_INSTANCES: Component[] = [];
/** @internal */
export const SCRATCH_SPAWN_IDS: number[] = [];
/** @internal */
export const SCRATCH_SPAWN_MAP = new Map<number, Component>();
/** @internal */
export const SCRATCH_SPAWN_DEFINITIONS: ComponentDefinition[] = [];

/** @internal */
export const SCRATCH_FIND_OTHER_IDS: number[] = [];

export function entity_is_alive(
   r_allocator: ResourceEntityAllocator,
   //
   entity_id: EntityId
): boolean {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   const alive = r_allocator.is_alive(entity_id);

   logger.trace(`entity '${entity_id}' (entity_is_alive): ${alive}`);

   return alive;
}

export function entity_spawn_defer(
   r_command_buffer: ResourceCommandBuffer,
   //
   definition: EntitySpawnDefinition
): void {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   const buffer = r_command_buffer.get_current_buffer();

   buffer.spawn_definitions.push(definition);

   logger.trace(`deferring spawn for entity with ${definition.children?.length ?? 0} direct children (thread: ${buffer.id})`);
}

export function entity_delete_defer(
   r_command_buffer: ResourceCommandBuffer,
   //
   entity: EntityId
): void {
   const buffer = r_command_buffer.get_current_buffer();

   buffer.delete_entity_commands.add(entity);
   buffer.component_adds.delete(entity);
   buffer.component_removes.delete(entity);
}

export async function entity_spawn_direct(
   world: IWorld,
   //
   allocator: IAllocator,
   //
   r_archetypes: ResourceArchetypeMap,
   r_entity_timeline: ResourceEntityTimeline,
   r_allocator: ResourceEntityAllocator,
   r_reactivity: ResourceReactiveRegistry,
   r_deleted_entities: ResourceEntitiesDeleted,
   r_component_entities: ResourceComponentEntities,
   r_component_last_write_tick: ResourceComponentLastWriteTick,
   r_world_tick: ResourceWorldTick,
   //
   writer_entity_created: IEventWriter<EventEntityCreated>,
   writer_component_added: IEventWriter<EventComponentAdded>,
   //
   definition: EntitySpawnDefinition,
   parent_id?: EntityId
): Promise<EntityId> {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   SCRATCH_SPAWN_INSTANCES.length = 0;
   SCRATCH_SPAWN_IDS.length = 0;
   SCRATCH_SPAWN_MAP.clear();
   SCRATCH_SPAWN_DEFINITIONS.length = 0;

   const entity = r_allocator.allocate();
   const entity_idx = entity_index(entity);

   r_entity_timeline.reset_entity(entity_idx);

   if (r_deleted_entities.data.has(entity_idx)) {
      r_deleted_entities.data.delete(entity_idx);
      r_reactivity.entities_removed.unset(entity_idx);

      if (r_archetypes.zombie_bitset_leafs) {
         const leaf_idx = entity_idx >>> 5;

         r_archetypes.zombie_bitset_leafs.set(leaf_idx, r_archetypes.zombie_bitset_leafs.get(leaf_idx)! & ~(1 << (entity_idx & 31)));
      }
   }

   logger.trace(`spawned new entity id: '${entity}' (index: '${entity_idx}')`);

   if (definition.bundles) {
      flatten_bundle(definition.bundles, SCRATCH_SPAWN_DEFINITIONS);
   }

   if (definition.components) {
      for (const def of definition.components) {
         SCRATCH_SPAWN_DEFINITIONS.push(def);
      }
   }

   for (const [ctor, initializer] of SCRATCH_SPAWN_DEFINITIONS) {
      const id = get_component_id(ctor);

      /// #if IS_SAFETY_ENABLED
      if (id === -1) {
         const message = `component '${ctor.name}' is not registered in the ALL_COMPONENTS registry`;

         logger.critical(message);
         throw new Error(message);
      }
      /// #endif

      const mutated_bitset = reactivity_get_or_create_bitset(r_reactivity, id, 'mutated', MAX_ENTITIES);

      const instance = allocator.create(
         ctor,
         //
         mutated_bitset,
         entity_idx
      );

      Object.assign(instance, initializer);

      if (SCRATCH_SPAWN_MAP.has(id)) {
         const prev_instance = SCRATCH_SPAWN_MAP.get(id)!;
         const idx = SCRATCH_SPAWN_INSTANCES.indexOf(prev_instance);

         if (idx > -1) {
            SCRATCH_SPAWN_INSTANCES.splice(idx, 1);
            SCRATCH_SPAWN_IDS.splice(idx, 1);
         }
      }

      SCRATCH_SPAWN_INSTANCES.push(instance);
      SCRATCH_SPAWN_IDS.push(id);
      SCRATCH_SPAWN_MAP.set(id, instance);
   }

   if (parent_id != null) {
      const id = get_component_id(ComponentChildOf);
      const mutated_bitset = reactivity_get_or_create_bitset(r_reactivity, id, 'mutated', MAX_ENTITIES);

      const child_of = component_construct(
         allocator,
         //
         ComponentChildOf,
         undefined,
         //
         mutated_bitset,
         entity_idx,
      );

      child_of.target_entity_id = parent_id;

      if (SCRATCH_SPAWN_MAP.has(id)) {
         const prev_instance = SCRATCH_SPAWN_MAP.get(id)!;
         const idx = SCRATCH_SPAWN_INSTANCES.indexOf(prev_instance);

         SCRATCH_SPAWN_INSTANCES.splice(idx, 1);
         SCRATCH_SPAWN_IDS.splice(idx, 1);
      }

      SCRATCH_SPAWN_INSTANCES.push(child_of);
      SCRATCH_SPAWN_IDS.push(id);
      SCRATCH_SPAWN_MAP.set(id, child_of);
   }

   SCRATCH_SPAWN_IDS.sort((a, b) => a - b);

   const target_archetype = archetype_find_or_create_from_sorted(
      allocator,
      //
      r_archetypes,
      //
      SCRATCH_SPAWN_IDS
   );

   archetype_add_entity_to(
      allocator,
      //
      r_archetypes,
      r_entity_timeline,
      //
      entity,
      target_archetype.id,
      SCRATCH_SPAWN_MAP,
      r_world_tick.data
   );

   for (const id of SCRATCH_SPAWN_IDS) {
      target_archetype.last_write_tick.set(id, r_world_tick.data);
   }

   writer_entity_created.send({
      entity_id: entity
   });

   const current_tick = r_world_tick.data;

   for (const component of SCRATCH_SPAWN_INSTANCES) {
      const id = get_component_id(component.constructor as ComponentConstructor);

      let sparse_set = r_component_entities.data.emplace(id);

      sparse_set.add(entity_idx);

      if (id !== -1) {
         const added_bitset = reactivity_get_or_create_bitset(r_reactivity, id, 'added', MAX_ENTITIES);

         added_bitset.set(entity_idx);
      }

      /// #if IS_SAFETY_ENABLED
      if (id >= MAX_COMPONENT_TYPES) {
         const message = `component id ${id} exceeds MAX_COMPONENT_TYPES`;

         logger.critical(message);
         throw new Error(message);
      }
      /// #endif

      r_component_last_write_tick.data.set(id, current_tick);

      writer_component_added.send({
         entity_id: entity,
         component: component
      });
   }

   if (
      definition.children
      && definition.children.length > 0
   ) {
      for (const child_def of definition.children) {
         await entity_spawn_direct(
            world,
            allocator,
            //
            r_archetypes,
            r_entity_timeline,
            r_allocator,
            r_reactivity,
            r_deleted_entities,
            r_component_entities,
            r_component_last_write_tick,
            r_world_tick,
            //
            writer_entity_created,
            writer_component_added,
            //
            child_def,
            entity
         );
      }
   }

   return entity;
}

export async function entity_create_direct(
   allocator: IAllocator,
   //
   r_archetypes: ResourceArchetypeMap,
   r_entity_timeline: ResourceEntityTimeline,
   r_allocator: ResourceEntityAllocator,
   r_reactivity: ResourceReactiveRegistry,
   r_deleted_entities: ResourceEntitiesDeleted,
   r_world_tick: ResourceWorldTick,
   //
   writer_entity_created: IEventWriter<EventEntityCreated>
): Promise<EntityId> {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   const entity = r_allocator.allocate();
   const entity_idx = entity_index(entity);

   r_entity_timeline.reset_entity(entity_idx);

   if (r_deleted_entities.data.has(entity_idx)) {
      r_deleted_entities.data.delete(entity_idx);
      r_reactivity.entities_removed.unset(entity_idx);

      if (r_archetypes.zombie_bitset_leafs) {
         const leaf_idx = entity_idx >>> 5;

         r_archetypes.zombie_bitset_leafs.set(leaf_idx, r_archetypes.zombie_bitset_leafs.get(leaf_idx)! & ~(1 << (entity_idx & 31)));
      }
   }

   const empty_archetype = archetype_find_or_create_from_sorted(
      allocator,
      //
      r_archetypes,
      //
      []
   );

   archetype_add_entity_to(
      allocator,
      //
      r_archetypes,
      r_entity_timeline,
      //
      entity,
      empty_archetype.id,
      new Map(),
      r_world_tick.data
   );

   logger.trace(`entity '${entity}' (idx ${entity_idx}) added to empty archetype ${empty_archetype.id}`);

   writer_entity_created.send({
      entity_id: entity
   });

   return entity;
}

export async function entity_delete_multiple_direct(
   world: IWorld,
   //
   allocator: IAllocator,
   //
   r_archetypes: ResourceArchetypeMap,
   r_entity_timeline: ResourceEntityTimeline,
   r_allocator: ResourceEntityAllocator,
   r_reactivity: ResourceReactiveRegistry,
   r_deleted_entities: ResourceEntitiesDeleted,
   r_component_entities: ResourceComponentEntities,
   r_component_last_write_tick: ResourceComponentLastWriteTick,
   r_relationship_registry: ResourceRelationshipRegistry,
   r_world_tick: ResourceWorldTick,
   //
   writer_component_removed: IEventWriter<EventComponentRemoved>,
   writer_entity_deleted: IEventWriter<EventEntityDeleted>,
   //
   entities_to_delete: EntityId[]
): Promise<Map<EntityId, boolean>> {
   const results = new Map<EntityId, boolean>();
   const visited_in_batch = new Set<EntityId>();

   for (const entity_id of entities_to_delete) {
      if (!visited_in_batch.has(entity_id)) {
         const deleted = await entity_delete_direct(
            world,
            //
            allocator,
            //
            r_archetypes,
            r_entity_timeline,
            r_allocator,
            r_reactivity,
            r_deleted_entities,
            r_component_entities,
            r_component_last_write_tick,
            r_relationship_registry,
            r_world_tick,
            //
            writer_component_removed,
            writer_entity_deleted,
            //
            entity_id,
            visited_in_batch
         );

         results.set(entity_id, deleted);
      } else {
         results.set(entity_id, false);
      }
   }

   return results;
}

export async function entity_delete_direct(
   world: IWorld,
   //
   allocator: IAllocator,
   //
   r_archetypes: ResourceArchetypeMap,
   r_entity_timeline: ResourceEntityTimeline,
   r_allocator: ResourceEntityAllocator,
   r_reactivity: ResourceReactiveRegistry,
   r_deleted_entities: ResourceEntitiesDeleted,
   r_component_entities: ResourceComponentEntities,
   r_component_last_write_tick: ResourceComponentLastWriteTick,
   r_relationship_registry: ResourceRelationshipRegistry,
   r_world_tick: ResourceWorldTick,
   //
   writer_component_removed: IEventWriter<EventComponentRemoved>,
   writer_entity_deleted: IEventWriter<EventEntityDeleted>,
   //
   entity_id: EntityId,
   visited_during_delete: Set<EntityId> = new Set()
): Promise<boolean> {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   if (visited_during_delete.has(entity_id)) {
      return false;
   }

   if (!r_allocator.is_alive(entity_id)) {
      return false;
   }

   const entity_idx = entity_index(entity_id);

   if (r_deleted_entities.data.has(entity_idx)) {
      return false;
   }

   visited_during_delete.add(entity_id);

   SCRATCH_REMOVED_COMPONENTS.clear();

   const success = archetype_remove_entity_from(
      allocator,
      //
      r_archetypes,
      r_entity_timeline,
      //
      entity_id,
      SCRATCH_REMOVED_COMPONENTS,
      r_world_tick.data
   );

   if (!success) {
      return false;
   }

   for (const [comp_id, component] of SCRATCH_REMOVED_COMPONENTS) {
      writer_component_removed.send({
         entity_id,
         component,
         is_overwrite: false
      });

      if (component instanceof RelationshipTargetBase) {
         const metadata = relationship_get_metadata_by_target(r_relationship_registry, component.constructor as ComponentConstructor);

         if (
            metadata
            && metadata.linked_spawn
         ) {
            logger.trace(`entity '${entity_id}': linked_spawn active for ${component.constructor.name}. recursively deleting: ${component.source_entities.size} entities`);

            for (const source_id of component.source_entities.values()) {
               await entity_delete_direct(
                  world,
                  //
                  allocator,
                  //
                  r_archetypes,
                  r_entity_timeline,
                  r_allocator,
                  r_reactivity,
                  r_deleted_entities,
                  r_component_entities,
                  r_component_last_write_tick,
                  r_relationship_registry,
                  r_world_tick,
                  //
                  writer_component_removed,
                  writer_entity_deleted,
                  //
                  source_id,
                  visited_during_delete
               );
            }
         }
      }

      if (comp_id !== -1) {
         const bitset = reactivity_get_or_create_bitset(r_reactivity, comp_id, 'removed', MAX_ENTITIES);

         bitset.set(entity_idx);
      }

      const sparse_set = r_component_entities.data.get(comp_id);

      if (sparse_set) {
         sparse_set.delete(entity_idx);

         if (sparse_set.size === 0) {
            r_component_entities.data.delete(comp_id);
         }
      }

      /// #if IS_SAFETY_ENABLED
      if (comp_id >= MAX_COMPONENT_TYPES) {
         const message = `component id ${comp_id} exceeds MAX_COMPONENT_TYPES`;

         logger.critical(message);
         throw new Error(message);
      }
      /// #endif

      r_component_last_write_tick.data.set(comp_id, r_world_tick.data);
   }

   r_reactivity.entities_removed.set(entity_idx);
   r_deleted_entities.data.add(entity_idx);
   r_allocator.deallocate(entity_id);

   writer_entity_deleted.send({
      entity_id
   });

   logger.trace(`entity '${entity_id}': deleted successfully`);

   return true;
}

export function entity_find_direct(
   r_allocator: ResourceEntityAllocator,
   r_deleted_entities: ResourceEntitiesDeleted,
   r_component_entities: ResourceComponentEntities,
   //
   component_ctors: ComponentConstructor[]
): EntityId | undefined {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   if (component_ctors.length === 0) {
      return;
   }

   /// #if LOGGER_HAS_TRACE
   const names = component_ctors.map(c => c.name).join(', ');

   logger.trace(`searching for FIRST entity with components: [${names}]`);
   /// #endif

   let smallest_set: IGuerreroSparseSet | undefined = undefined;
   let smallest_set_id: number = -1;

   SCRATCH_FIND_OTHER_IDS.length = 0;

   for (const ctor of component_ctors) {
      const id = get_component_id(ctor);
      const current_set = r_component_entities.data.get(id);

      if (
         !current_set
         || current_set.size === 0
      ) {
         logger.trace(`   -> component ${ctor.name} (id ${id}) has no entities, returning nothing`);

         return;
      }

      if (
         !smallest_set
         || current_set.size < smallest_set.size
      ) {
         if (smallest_set_id !== -1) {
            SCRATCH_FIND_OTHER_IDS.push(smallest_set_id);
         }

         smallest_set = current_set;
         smallest_set_id = id;
      } else {
         SCRATCH_FIND_OTHER_IDS.push(id);
      }
   }

   /// #if IS_SAFETY_ENABLED
   if (!smallest_set) {
      const message = `smallest_set not found despite checks`;

      logger.critical(message);
      throw new Error(message);
   }
   /// #endif

   logger.trace(`   -> iterating smallest set for id ${smallest_set_id} (size ${smallest_set.size})`);

   for (const entity_idx of smallest_set.values()) {
      if (r_deleted_entities.data.has(entity_idx)) {
         continue;
      }

      const gen = r_allocator.generations.get(entity_idx)!;
      const entity_id = entity_id_create(entity_idx, gen);

      if (!r_allocator.is_alive(entity_id)) {
         continue;
      }

      let match = true;

      for (const other_id of SCRATCH_FIND_OTHER_IDS) {
         const other_set = r_component_entities.data.get(other_id);

         if (
            !other_set
            || !other_set.has(entity_idx)
         ) {
            match = false;

            break;
         }
      }

      if (match) {
         logger.trace(`   -> found first matching entity: ${entity_id}`);

         return entity_id;
      }
   }

   logger.trace(' -> no matching active entity found after iterating smallest set');

   return;
}

export function entity_find_multiple_direct(
   r_allocator: ResourceEntityAllocator,
   r_deleted_entities: ResourceEntitiesDeleted,
   r_component_entities: ResourceComponentEntities,
   //
   component_ctors: ComponentConstructor[]
): Set<EntityId> {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   const result_set = new Set<EntityId>();

   if (component_ctors.length === 0) {
      return result_set;
   }

   /// #if LOGGER_HAS_TRACE
   const names = component_ctors.map(c => c.name).join(', ');

   logger.trace(`searching for ALL entities with components: [${names}]`);
   /// #endif

   let smallest_set: IGuerreroSparseSet | undefined = undefined;
   let smallest_set_id: number = -1;

   SCRATCH_FIND_OTHER_IDS.length = 0;

   for (const ctor of component_ctors) {
      const id = get_component_id(ctor);
      const current_set = r_component_entities.data.get(id);

      if (
         !current_set
         || current_set.size === 0
      ) {
         logger.trace(`   -> component ${ctor.name} (id ${id}) has no entities, returning empty set`);

         return result_set;
      }

      if (
         !smallest_set
         || current_set.size < smallest_set.size
      ) {
         if (smallest_set_id !== -1) {
            SCRATCH_FIND_OTHER_IDS.push(smallest_set_id);
         }

         smallest_set = current_set;
         smallest_set_id = id;
      } else {
         SCRATCH_FIND_OTHER_IDS.push(id);
      }
   }

   /// #if IS_SAFETY_ENABLED
   if (!smallest_set) {
      const message = `smallest_set not found despite checks`;

      logger.critical(message);
      throw new Error(message);
   }
   /// #endif

   logger.trace(`   -> iterating smallest set for id ${smallest_set_id} (size ${smallest_set.size})`);

   for (const entity_idx of smallest_set.values()) {
      if (r_deleted_entities.data.has(entity_idx)) {
         continue;
      }

      const gen = r_allocator.generations.get(entity_idx)!;
      const entity_id = entity_id_create(entity_idx, gen);

      if (!r_allocator.is_alive(entity_id)) {
         continue;
      }

      let match = true;

      for (const other_id of SCRATCH_FIND_OTHER_IDS) {
         const other_set = r_component_entities.data.get(other_id);

         if (
            !other_set
            || !other_set.has(entity_idx)
         ) {
            match = false;

            break;
         }
      }

      if (match) {
         result_set.add(entity_id);
      }
   }

   logger.trace(`   -> found ${result_set.size} matching entities`);

   return result_set;
}

export function entity_parent_get(
   world: IWorld,
   //
   child_id: EntityId
): EntityId | undefined {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   const child_of_comp = world.component_get(child_id, ComponentChildOf);

   if (child_of_comp) {
      const parent_id = child_of_comp.target_entity_id;

      logger.trace(`entity '${child_id}': found parent ${parent_id} via ComponentChildOf`);

      return parent_id;
   }

   logger.trace(`entity '${child_id}': ComponentChildOf not found`);

   return;
}

export function entity_children_get(
   world: IWorld,
   //
   parent_id: EntityId
): EntityId[] {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   const children_comp = world.component_get(parent_id, ComponentChildren);

   if (children_comp) {
      const children_copy = [...children_comp.source_entities.values()];

      logger.trace(`entity '${parent_id}': found ${children_comp.source_entities.size} children: [${children_copy.join(', ')}]`);

      return children_copy;
   }

   logger.trace(`entity '${parent_id}': ComponentChildren not found or entity not alive`);

   return [];
}

export async function entity_parent_set_direct(
   world: IWorld,
   //
   writer_child_added: IEventWriter<EventEntityChildAdded>,
   writer_child_removed: IEventWriter<EventEntityChildRemoved>,
   writer_parent_set: IEventWriter<EventEntityParentSet>,
   //
   child_id: EntityId,
   parent_id?: EntityId
): Promise<boolean> {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   if (!world.entity_is_alive(child_id)) {
      const message = `entity '${child_id}': cannot set parent, child entity is not alive`;

      logger.critical(message);
      throw new Error(message);
   }

   if (
      parent_id != null
      && !world.entity_is_alive(parent_id)
   ) {
      const message = `entity '${child_id}': cannot set parent to '${parent_id}', target parent entity is not alive`;

      logger.critical(message);
      throw new Error(message);
   }

   if (child_id === parent_id) {
      logger.warn(`entity '${child_id}': cannot set parent to self`);

      return false;
   }

   const current_parent_comp = world.component_get(child_id, ComponentChildOf);
   const current_parent_id = current_parent_comp?.target_entity_id;

   if (current_parent_id === parent_id) {
      logger.trace(`entity '${child_id}': already parented to '${parent_id}', no change needed`);

      return true;
   }

   if (parent_id != null) {
      logger.trace(`entity '${child_id}': adding/overwriting ComponentChildOf for new parent ${parent_id}`);

      const success = await world.component_add_multiple_direct(
         child_id,
         [
            [ComponentChildOf, { target_entity_id: parent_id }]
         ]
      );

      if (success) {
         let children_comp = world.component_get(parent_id, ComponentChildren);

         if (!children_comp) {
            await world.component_add_multiple_direct(
               parent_id,

               [[ComponentChildren, {}]
               ]
            );

            children_comp = world.component_get(parent_id, ComponentChildren);
         }

         if (
            children_comp
            && !children_comp.source_entities.has(child_id)
         ) {
            children_comp.source_entities.add(child_id);

            writer_child_added.send({
               parent_id,
               child_id
            });

            writer_parent_set.send({
               child_id,
               new_parent_id: parent_id,
               old_parent_id: current_parent_id
            });
         }
      }

      return success;
   } else {
      if (current_parent_comp) {
         logger.trace(`entity '${child_id}': removing ComponentChildOf (pointing to ${current_parent_id})`);

         const success = await world.component_remove_multiple_direct(
            child_id,
            [ComponentChildOf]
         );

         if (
            success
            && current_parent_id != null
         ) {
            const children_comp = world.component_get(current_parent_id, ComponentChildren);

            if (
               children_comp
               && children_comp.source_entities.has(child_id)
            ) {
               children_comp.source_entities.delete(child_id);

               writer_child_removed.send({
                  parent_id: current_parent_id,
                  child_id
               });

               writer_parent_set.send({
                  child_id,
                  new_parent_id: undefined,
                  old_parent_id: current_parent_id
               });
            }
         }

         return success;
      }

      return false;
   }
}

export function entity_each(
   allocator: IAllocator,
   //
   r_archetypes: ResourceArchetypeMap,
   r_entity_timeline: ResourceEntityTimeline,
   r_query_cache: ResourceQueryCache,
   r_reactivity: ResourceReactiveRegistry,
   r_entity_allocator: ResourceEntityAllocator,
   //
   callback: (entity_id: EntityId) => void | boolean,
   options: IViewOptions = {}
): void {
   using context = resolve_query_context(
      allocator,
      //
      r_archetypes,
      r_entity_timeline,
      r_query_cache,
      r_reactivity,
      r_entity_allocator,
      //
      [],
      options
   );

   if (context.is_empty) {
      return;
   }

   const fn = get_or_compile_query_function(context.cache_key, [], context.is_reactive, QueryMode.Direct, QueryTarget.Entity, false);

   fn(context.execution_args, undefined, undefined, undefined, 0, callback, 0);
}

export async function entity_each_async(
   allocator: IAllocator,
   //
   r_archetypes: ResourceArchetypeMap,
   r_entity_timeline: ResourceEntityTimeline,
   r_query_cache: ResourceQueryCache,
   r_reactivity: ResourceReactiveRegistry,
   r_entity_allocator: ResourceEntityAllocator,
   //
   callback: (entity_id: EntityId) => Promise<void | boolean> | void | boolean,
   options: IViewOptions = {}
): Promise<void> {
   using context = resolve_query_context(
      allocator,
      //
      r_archetypes,
      r_entity_timeline,
      r_query_cache,
      r_reactivity,
      r_entity_allocator,
      //
      [],
      options
   );

   if (context.is_empty) {
      return;
   }

   const fn = get_or_compile_query_function(context.cache_key, [], context.is_reactive, QueryMode.Direct, QueryTarget.Entity, true);

   await fn(context.execution_args, undefined, undefined, undefined, 0, callback, ASYNC_YIELD_BATCH_SIZE);
}

export function entity_view(
   allocator: IAllocator,
   //
   r_archetypes: ResourceArchetypeMap,
   r_entity_timeline: ResourceEntityTimeline,
   r_query_cache: ResourceQueryCache,
   r_reactivity: ResourceReactiveRegistry,
   r_entity_allocator: ResourceEntityAllocator,
   //
   options: IViewOptions = {}
): IterableIterator<EntityId> {
   using context = resolve_query_context(
      allocator,
      //
      r_archetypes,
      r_entity_timeline,
      r_query_cache,
      r_reactivity,
      r_entity_allocator,
      //
      [],
      options
   );

   if (context.is_empty) {
      return {
         next: () => ({
            value: undefined,
            done: true
         }),
         [Symbol.iterator]: function () {
            return this;
         }
      } as IterableIterator<EntityId>;
   }

   const fn = get_or_compile_query_function(context.cache_key, [], context.is_reactive, QueryMode.Batch, QueryTarget.Entity, false);

   return new EntityBatchIterator(fn, context.execution_args);
}