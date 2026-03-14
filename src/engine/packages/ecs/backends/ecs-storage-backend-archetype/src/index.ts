'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/backends/ecs-storage-backend-archetype/src/index.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { IAllocator, IView } from '@eldritch-engine/type-utils/guerrero/index';
import type { IViewInspector, InspectedNode, InspectionOptions } from '@eldritch-engine/type-utils/guerrero/inspector';
import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';

import type { IWorld } from '@eldritch-engine/ecs-core/types/world';
import type { IWorldStorageBackend, IEventWriter, IViewOptions, QueryRequest } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { type Component, type ComponentDependencies, type ComponentConstructor, type ComponentDefinition, type ComponentInitializer, MAX_COMPONENT_TYPES } from '@eldritch-engine/ecs-core/types/component';
import type { Resource, ResourceConstructor, ResourceDefinition } from '@eldritch-engine/ecs-core/types/resource';
import type { EntitySpawnDefinition, EntityId } from '@eldritch-engine/ecs-core/types/entity';
import { Schedule, is_fixed_schedule } from '@eldritch-engine/ecs-core/types/schedule';
import type { EventConstructor } from '@eldritch-engine/ecs-core/types/event';
import type { EventInput, EventReader } from '@eldritch-engine/ecs-core/types/markers';

import { get_event_id } from '@eldritch-engine/ecs-core/registries';

import { ResourceCommandBuffer } from '@eldritch-engine/ecs-core/ecs/resources/command_buffer';
import { ResourceLoopControl } from '@eldritch-engine/ecs-core/ecs/resources/loop_control';
import { ResourceRelationshipRegistry } from '@eldritch-engine/ecs-core/ecs/resources/relationship';
import { ResourceEntityAllocator } from '@eldritch-engine/ecs-core/ecs/resources/entity_allocator';

import {
   ResourceEntitiesDeleted,
   ResourceComponentEntities,
   ResourceComponentLastWriteTick,
   ResourceSystemLastWriteTick,
   ResourceWorldTick,
   ResourceDeltaTimeLogical,
   ResourceDeltaTimeLogicalReal,
   ResourceDeltaTimeRender,
   ResourceDeltaTimeRenderReal,
   ResourceCheckDependsComponent,
   ResourceCheckDependsSystem,
   ResourceCurrentSchedule,
   ResourceStateRegistry
} from '@eldritch-engine/ecs-core/ecs/resources/core';

import {
   ResourceHistoryPolicy,
   ResourceComponentHistory,
   ResourceGlobalVersion
} from '@eldritch-engine/ecs-core/ecs/resources/history';

import { ResourceReactiveRegistry } from '@eldritch-engine/ecs-core/ecs/resources/reactivity';

import { ResourceArchetypeMap } from '@self/ecs/resources/archetype';
import { ResourceEntityTimeline } from '@self/ecs/resources/entity_timeline';
import { ResourceQueryCache } from '@self/ecs/resources/query_cache';
import { ResourceEventFrameCacheFixed, ResourceEventFrameCacheRender, type EventBuffer } from '@self/ecs/resources/event';

import { ALL_RESOURCES, get_resource_id } from '@eldritch-engine/ecs-core/registries';

import {
   resource_add_defer,
   resource_add_direct,
   resource_remove_defer,
   resource_remove_direct
} from '@self/operations/resource';

import {
   entity_spawn_defer,
   entity_spawn_direct,
   entity_create_direct,
   entity_delete_defer,
   entity_delete_multiple_direct,
   entity_delete_direct,
   entity_find_direct,
   entity_find_multiple_direct,
   entity_is_alive,
   entity_parent_get,
   entity_children_get,
   entity_parent_set_direct,
   entity_view,
   entity_each,
   entity_each_async
} from '@self/operations/entity';

import {
   component_add_multiple_defer,
   component_add_multiple_direct,
   component_construct,
   component_get,
   component_get_all,
   component_get_multiple,
   component_has,
   component_has_multiple,
   component_is_registered,
   component_remove_multiple_defer,
   component_remove_multiple_direct,
   component_validate_dependencies,
   component_view,
   component_each,
   component_each_async
} from '@self/operations/component';

import {
   state_in,
   state_just_entered,
   state_just_exited,
   state_set_defer,
   state_set_direct
} from '@self/operations/state';

import {
   archetype_find_or_create
} from '@self/operations/archetype';

import {
   EventEntityCreated,
   EventEntityDeleted,
   EventComponentAdded,
   EventComponentRemoved,
   EventResourceAdded,
   EventResourceRemoved,
   EventEntityChildAdded,
   EventEntityChildRemoved,
   EventEntityParentSet,
   EventStateChanged
} from '@eldritch-engine/ecs-core/ecs/events/core_events';

import { MAX_ENTITIES, MAX_TIMELINE_RECORDS } from '@self/constants';

import { resolve_query_context, get_or_compile_query_function } from '@self/operations/query/resolution';
import { QueryMode, QueryTarget } from '@self/operations/query/types';

import { ArchetypeStorageInternalPlugin } from '@self/ecs/plugin';

export class WorldStorageBackendArchetype implements IWorldStorageBackend {
   z_$resource_world!: IWorld;

   z_$resource_archetype_map!: ResourceArchetypeMap;
   z_$resource_entity_timeline!: ResourceEntityTimeline;
   z_$resource_query_cache!: ResourceQueryCache;
   z_$resource_reactive_registry!: ResourceReactiveRegistry;
   z_$resource_command_buffer!: ResourceCommandBuffer;
   z_$resource_relationship_registry!: ResourceRelationshipRegistry;
   z_$resource_entity_allocator!: ResourceEntityAllocator;
   z_$resource_deleted_entities!: ResourceEntitiesDeleted;
   z_$resource_component_entities!: ResourceComponentEntities;
   z_$resource_component_last_write_tick!: ResourceComponentLastWriteTick;
   z_$resource_system_last_write_tick!: ResourceSystemLastWriteTick;
   z_$resource_world_tick!: ResourceWorldTick;
   z_$resource_loop_control!: ResourceLoopControl;
   z_$resource_delta_time_logical!: ResourceDeltaTimeLogical;
   z_$resource_delta_time_logical_real!: ResourceDeltaTimeLogicalReal;
   z_$resource_delta_time_render!: ResourceDeltaTimeRender;
   z_$resource_delta_time_render_real!: ResourceDeltaTimeRenderReal;
   z_$resource_current_schedule!: ResourceCurrentSchedule;
   z_$resource_history_policy!: ResourceHistoryPolicy;
   z_$resource_component_history!: ResourceComponentHistory;
   z_$resource_global_version!: ResourceGlobalVersion;
   z_$resource_state_registry!: ResourceStateRegistry;
   z_$resource_event_cache_fixed!: ResourceEventFrameCacheFixed;
   z_$resource_event_cache_render!: ResourceEventFrameCacheRender;

   z_$w_entity_created!: IEventWriter<EventEntityCreated>;
   z_$w_entity_deleted!: IEventWriter<EventEntityDeleted>;
   z_$w_component_added!: IEventWriter<EventComponentAdded>;
   z_$w_component_removed!: IEventWriter<EventComponentRemoved>;
   z_$w_resource_added!: IEventWriter<EventResourceAdded>;
   z_$w_resource_removed!: IEventWriter<EventResourceRemoved>;
   z_$w_child_added!: IEventWriter<EventEntityChildAdded>;
   z_$w_child_removed!: IEventWriter<EventEntityChildRemoved>;
   z_$w_parent_set!: IEventWriter<EventEntityParentSet>;
   z_$w_state_changed!: IEventWriter<EventStateChanged>;

   z_$event_channels_fixed: Map<number, any[]> = new Map();
   z_$event_channels_render: Map<number, any[]> = new Map();
   z_$event_known_types: Set<new () => object> = new Set();

   z_$event_writer_cache: Map<string, IEventWriter<any>> = new Map();

   z_$allocator: IAllocator;
   z_$buffer: ArrayBufferLike;
   z_$memory_size: number;

   constructor(
      options?: {
         memory_size?: number;
         shared_buffer?: boolean;
      }
   ) {
      this.z_$memory_size = options?.memory_size ?? (512 * (1024 * 1024));

      this.z_$buffer = new (options?.shared_buffer ? SharedArrayBuffer : ArrayBuffer)(this.z_$memory_size);
      this.z_$allocator = new TlsfAllocator(this.z_$buffer);
   }

   async in_scheduler_initialize(world: IWorld) {
      await world.add_plugins([
         new ArchetypeStorageInternalPlugin()
      ]);
   }

   initialize(world: IWorld) {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      this.z_$resource_world = world;

      this.z_$w_entity_created = this.z_$create_smart_writer(EventEntityCreated);
      this.z_$w_entity_deleted = this.z_$create_smart_writer(EventEntityDeleted);
      this.z_$w_component_added = this.z_$create_smart_writer(EventComponentAdded);
      this.z_$w_component_removed = this.z_$create_smart_writer(EventComponentRemoved);
      this.z_$w_resource_added = this.z_$create_smart_writer(EventResourceAdded);
      this.z_$w_resource_removed = this.z_$create_smart_writer(EventResourceRemoved);
      this.z_$w_child_added = this.z_$create_smart_writer(EventEntityChildAdded);
      this.z_$w_child_removed = this.z_$create_smart_writer(EventEntityChildRemoved);
      this.z_$w_parent_set = this.z_$create_smart_writer(EventEntityParentSet);
      this.z_$w_state_changed = this.z_$create_smart_writer(EventStateChanged);

      this.resource_add_direct([ResourceReactiveRegistry, {}], { skip_mutation: true });
      this.z_$resource_reactive_registry = world.storage.get(ResourceReactiveRegistry)!;
      this.z_$initialize_resource_bitsets();

      const registry_id = get_resource_id(ResourceReactiveRegistry);
      this.z_$resource_reactive_registry.resources_added.set(registry_id);
      this.z_$resource_reactive_registry.resources_mutated.set(registry_id);

      this.resource_add_direct([ResourceLoopControl, {}]);
      this.resource_add_direct([ResourceDeltaTimeLogical, {}]);
      this.resource_add_direct([ResourceDeltaTimeLogicalReal, {}]);
      this.resource_add_direct([ResourceDeltaTimeRender, {}]);
      this.resource_add_direct([ResourceDeltaTimeRenderReal, {}]);
      this.resource_add_direct([ResourceCommandBuffer, {}]);
      this.resource_add_direct([ResourceRelationshipRegistry, {}]);
      this.resource_add_direct([ResourceEntityAllocator, {}]);
      this.resource_add_direct([ResourceEntitiesDeleted, {}]);
      this.resource_add_direct([ResourceComponentEntities, {}]);
      this.resource_add_direct([ResourceComponentLastWriteTick, {}]);
      this.resource_add_direct([ResourceSystemLastWriteTick, {}]);
      this.resource_add_direct([ResourceWorldTick, {}]);
      this.resource_add_direct([ResourceCurrentSchedule, {}]);
      this.resource_add_direct([ResourceCheckDependsComponent, {}]);
      this.resource_add_direct([ResourceCheckDependsSystem, {}]);
      //
      this.resource_add_direct([ResourceEventFrameCacheFixed, {}]);
      this.resource_add_direct([ResourceEventFrameCacheRender, {}]);
      //
      this.resource_add_direct([ResourceStateRegistry, {}]);
      //
      this.resource_add_direct([ResourceQueryCache, {}]);
      this.resource_add_direct([ResourceArchetypeMap, {}]);
      this.resource_add_direct([ResourceEntityTimeline, {}]);
      //
      this.resource_add_direct([ResourceHistoryPolicy, {}]);
      this.resource_add_direct([ResourceComponentHistory, {}]);
      this.resource_add_direct([ResourceGlobalVersion, {}]);

      this.z_$resource_query_cache = world.storage.get(ResourceQueryCache)!;
      this.z_$resource_archetype_map = world.storage.get(ResourceArchetypeMap)!;
      this.z_$resource_entity_timeline = world.storage.get(ResourceEntityTimeline)!;
      this.z_$resource_loop_control = world.storage.get(ResourceLoopControl)!;
      this.z_$resource_delta_time_logical = world.storage.get(ResourceDeltaTimeLogical)!;
      this.z_$resource_delta_time_logical_real = world.storage.get(ResourceDeltaTimeLogicalReal)!;
      this.z_$resource_delta_time_render = world.storage.get(ResourceDeltaTimeRender)!;
      this.z_$resource_delta_time_render_real = world.storage.get(ResourceDeltaTimeRenderReal)!;
      this.z_$resource_command_buffer = world.storage.get(ResourceCommandBuffer)!;
      this.z_$resource_relationship_registry = world.storage.get(ResourceRelationshipRegistry)!;
      this.z_$resource_entity_allocator = world.storage.get(ResourceEntityAllocator)!;
      this.z_$resource_deleted_entities = world.storage.get(ResourceEntitiesDeleted)!;
      this.z_$resource_component_entities = world.storage.get(ResourceComponentEntities)!;
      this.z_$resource_component_last_write_tick = world.storage.get(ResourceComponentLastWriteTick)!;
      this.z_$resource_system_last_write_tick = world.storage.get(ResourceSystemLastWriteTick)!;
      this.z_$resource_world_tick = world.storage.get(ResourceWorldTick)!;
      this.z_$resource_current_schedule = world.storage.get(ResourceCurrentSchedule)!;
      this.z_$resource_history_policy = world.storage.get(ResourceHistoryPolicy)!;
      this.z_$resource_component_history = world.storage.get(ResourceComponentHistory)!;
      this.z_$resource_global_version = world.storage.get(ResourceGlobalVersion)!;
      this.z_$resource_state_registry = world.storage.get(ResourceStateRegistry)!;
      this.z_$resource_event_cache_fixed = world.storage.get(ResourceEventFrameCacheFixed)!;
      this.z_$resource_event_cache_render = world.storage.get(ResourceEventFrameCacheRender)!;

      this.z_$resource_archetype_map.zombie_bitset_leafs.length = (MAX_ENTITIES >>> 5) + 1;

      this.z_$resource_entity_timeline.head_records.length = MAX_ENTITIES;
      this.z_$resource_entity_timeline.records_archetype_id.length = MAX_TIMELINE_RECORDS;
      this.z_$resource_entity_timeline.records_page_index.length = MAX_TIMELINE_RECORDS;
      this.z_$resource_entity_timeline.records_row_index.length = MAX_TIMELINE_RECORDS;
      this.z_$resource_entity_timeline.records_tick_start.length = MAX_TIMELINE_RECORDS;
      this.z_$resource_entity_timeline.records_tick_end.length = MAX_TIMELINE_RECORDS;
      this.z_$resource_entity_timeline.records_prev_index.length = MAX_TIMELINE_RECORDS;

      this.z_$resource_reactive_registry.entities_removed.leafs.length = (MAX_ENTITIES >>> 5) + 1;
      this.z_$resource_reactive_registry.entities_removed.summary.length = ((MAX_ENTITIES >>> 5) >>> 5) + 1;

      this.z_$resource_history_policy.component_policies.length = MAX_COMPONENT_TYPES;

      archetype_find_or_create(
         this.z_$allocator,
         //
         this.z_$resource_archetype_map,
         // 
         new Set()
      );

      logger.trace('world storage archetype backend initialized successfully');
   }

   cleanup() {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      logger.trace('starting storage backend cleanup...');

      if (!this.z_$resource_archetype_map) {
         return;
      }

      for (const archetype of this.z_$resource_archetype_map.archetypes_by_id.values()) {
         if (!archetype) {
            continue;
         }

         for (let i = 0; i < archetype.pages.length; i++) {
            const page = archetype.pages[i];

            if (!page) {
               continue;
            }

            if (page.data_buffer_ptr !== 0) {
               this.z_$allocator.free(page.data_buffer_ptr);
            }

            page.free();

            this.z_$allocator.destroy(page);
         }

         this.z_$allocator.destroy(archetype);
      }

      this.z_$resource_archetype_map.archetypes_by_id.clear();
      this.z_$resource_archetype_map.archetypes_by_internal_id.clear();
      this.z_$resource_archetype_map.archetypes_by_component_id.clear();

      this.z_$event_writer_cache.clear();
      this.z_$event_known_types.clear();
      this.event_clear_all_channels();

      logger.trace('storage backend components and archetypes freed');
   }

   z_$initialize_resource_bitsets() {
      const total_resources = ALL_RESOURCES.length;
      const leaf_count = (total_resources >>> 5) + 1;
      const summary_count = (leaf_count >>> 5) + 1;

      this.z_$resource_reactive_registry.resources_added.leafs.length = leaf_count;
      this.z_$resource_reactive_registry.resources_added.summary.length = summary_count;

      this.z_$resource_reactive_registry.resources_mutated.leafs.length = leaf_count;
      this.z_$resource_reactive_registry.resources_mutated.summary.length = summary_count;

      this.z_$resource_reactive_registry.resources_removed.leafs.length = leaf_count;
      this.z_$resource_reactive_registry.resources_removed.summary.length = summary_count;
   }

   resource_add_defer(definition: ResourceDefinition) {
      resource_add_defer(
         this.z_$resource_command_buffer,
         //
         definition
      );
   }

   resource_add_direct(
      definition: ResourceDefinition,
      options?: {
         skip_mutation?: boolean;
      }
   ) {
      resource_add_direct(
         this.z_$resource_world,
         this.z_$allocator,
         //
         this.z_$resource_reactive_registry,
         //
         this.z_$w_resource_added,
         this.z_$w_resource_removed,
         //
         definition,
         options
      );
   }

   resource_remove_defer(resource_ctor: ResourceConstructor): void {
      resource_remove_defer(
         this.z_$resource_command_buffer,
         //
         resource_ctor
      );
   }

   resource_remove_direct(resource_ctor: ResourceConstructor): boolean {
      return resource_remove_direct(
         this.z_$resource_world,
         this.z_$resource_reactive_registry,
         //
         this.z_$w_resource_removed,
         //
         resource_ctor
      );
   }

   entity_spawn_defer<T extends Component[]>(
      definition: EntitySpawnDefinition<T>
   ) {
      return entity_spawn_defer(
         this.z_$resource_command_buffer,
         //
         definition
      );
   }

   async entity_spawn_direct<T extends Component[]>(
      definition: EntitySpawnDefinition<T>,
      parent_id?: EntityId
   ) {
      return await entity_spawn_direct(
         this.z_$resource_world,
         this.z_$allocator,
         //
         this.z_$resource_archetype_map,
         this.z_$resource_entity_timeline,
         this.z_$resource_entity_allocator,
         this.z_$resource_reactive_registry,
         this.z_$resource_deleted_entities,
         this.z_$resource_component_entities,
         this.z_$resource_component_last_write_tick,
         this.z_$resource_world_tick,
         //
         this.z_$w_entity_created,
         this.z_$w_component_added,
         //
         definition,
         parent_id
      );
   }

   async entity_create_direct() {
      return await entity_create_direct(
         this.z_$allocator,
         //
         this.z_$resource_archetype_map,
         this.z_$resource_entity_timeline,
         this.z_$resource_entity_allocator,
         this.z_$resource_reactive_registry,
         this.z_$resource_deleted_entities,
         this.z_$resource_world_tick,
         //
         this.z_$w_entity_created
      );
   }

   entity_delete_defer(
      entity: EntityId
   ): void {
      entity_delete_defer(
         this.z_$resource_command_buffer,
         //
         entity
      );
   }

   async entity_delete_multiple_direct(
      entities_to_delete: EntityId[]
   ) {
      return await entity_delete_multiple_direct(
         this.z_$resource_world,
         //
         this.z_$allocator,
         //
         this.z_$resource_archetype_map,
         this.z_$resource_entity_timeline,
         this.z_$resource_entity_allocator,
         this.z_$resource_reactive_registry,
         this.z_$resource_deleted_entities,
         this.z_$resource_component_entities,
         this.z_$resource_component_last_write_tick,
         this.z_$resource_relationship_registry,
         this.z_$resource_world_tick,
         //
         this.z_$w_component_removed,
         this.z_$w_entity_deleted,
         //
         entities_to_delete
      );
   }

   async entity_delete_direct(
      entity_id: EntityId,
      visited_during_delete: Set<EntityId> = new Set()
   ) {
      return await entity_delete_direct(
         this.z_$resource_world,
         //
         this.z_$allocator,
         //
         this.z_$resource_archetype_map,
         this.z_$resource_entity_timeline,
         this.z_$resource_entity_allocator,
         this.z_$resource_reactive_registry,
         this.z_$resource_deleted_entities,
         this.z_$resource_component_entities,
         this.z_$resource_component_last_write_tick,
         this.z_$resource_relationship_registry,
         this.z_$resource_world_tick,
         //
         this.z_$w_component_removed,
         this.z_$w_entity_deleted,
         //
         entity_id,
         visited_during_delete
      );
   }

   entity_find_direct(
      component_ctors: ComponentConstructor[]
   ) {
      return entity_find_direct(
         this.z_$resource_entity_allocator,
         this.z_$resource_deleted_entities,
         this.z_$resource_component_entities,
         //
         component_ctors
      );
   }

   entity_find_multiple_direct(
      component_ctors: ComponentConstructor[]
   ) {
      return entity_find_multiple_direct(
         this.z_$resource_entity_allocator,
         this.z_$resource_deleted_entities,
         this.z_$resource_component_entities,
         //
         component_ctors
      );
   }

   entity_is_alive(
      entity_id: EntityId
   ) {
      return entity_is_alive(
         this.z_$resource_entity_allocator,
         //
         entity_id
      );
   }

   entity_parent_get(
      child_id: EntityId
   ) {
      return entity_parent_get(
         this.z_$resource_world,
         //
         child_id
      );
   }

   entity_children_get(
      parent_id: EntityId
   ) {
      return entity_children_get(
         this.z_$resource_world,
         //
         parent_id
      );
   }

   async entity_parent_set_direct(
      child_id: EntityId,
      parent_id?: EntityId
   ) {
      return await entity_parent_set_direct(
         this.z_$resource_world,
         //
         this.z_$w_child_added,
         this.z_$w_child_removed,
         this.z_$w_parent_set,
         //
         child_id,
         parent_id
      );
   }

   entity_each(
      callback: (entity_id: EntityId) => void | boolean,
      options: IViewOptions = {}
   ): void {
      entity_each(
         this.z_$allocator,
         //
         this.z_$resource_archetype_map,
         this.z_$resource_entity_timeline,
         this.z_$resource_query_cache,
         this.z_$resource_reactive_registry,
         this.z_$resource_entity_allocator,
         //
         callback,
         options
      );
   }

   async entity_each_async(
      callback: (entity_id: EntityId) => Promise<void | boolean> | void | boolean,
      options: IViewOptions = {}
   ): Promise<void> {
      await entity_each_async(
         this.z_$allocator,
         //
         this.z_$resource_archetype_map,
         this.z_$resource_entity_timeline,
         this.z_$resource_query_cache,
         this.z_$resource_reactive_registry,
         this.z_$resource_entity_allocator,
         //
         callback,
         options
      );
   }

   entity_view(
      options: IViewOptions = {}
   ): IterableIterator<EntityId> {
      return entity_view(
         this.z_$allocator,
         //
         this.z_$resource_archetype_map,
         this.z_$resource_entity_timeline,
         this.z_$resource_query_cache,
         this.z_$resource_reactive_registry,
         this.z_$resource_entity_allocator,
         //
         options
      );
   }

   component_has(
      entity_id: EntityId,
      component_ctor: ComponentConstructor
   ) {
      return component_has(
         this.z_$resource_archetype_map,
         this.z_$resource_entity_timeline,
         // 
         entity_id,
         component_ctor
      );
   }

   component_has_multiple(
      entity_id: EntityId,
      component_ctors: ComponentConstructor[]
   ) {
      return component_has_multiple(
         this.z_$resource_archetype_map,
         this.z_$resource_entity_timeline,
         // 
         entity_id,
         component_ctors
      );
   }

   component_get<C extends Component>(
      entity_id: EntityId,
      component_ctor: ComponentConstructor<C>
   ): C | undefined {
      return component_get(
         this.z_$allocator,
         //
         this.z_$resource_archetype_map,
         this.z_$resource_entity_timeline,
         //
         entity_id,
         component_ctor as ComponentConstructor
      ) as C | undefined;
   }

   component_get_multiple<CC extends Component[]>(
      entity_id: EntityId,
      component_ctors: ComponentConstructor[]
   ): {
         [K in keyof CC]: CC[K] | undefined
      } {
      return component_get_multiple(
         this.z_$allocator,
         //
         this.z_$resource_archetype_map,
         this.z_$resource_entity_timeline,
         //
         entity_id,
         component_ctors
      ) as CC;
   }

   component_add_multiple_defer<T extends Component[]>(
      entity: EntityId,
      component_definitions: { [K in keyof T]: ComponentDefinition<T[K]> }
   ) {
      return component_add_multiple_defer(
         this.z_$resource_command_buffer,
         //
         entity,
         component_definitions
      );
   }

   async component_add_multiple_direct<T extends Component[]>(
      entity: EntityId,
      component_definitions: { [K in keyof T]: ComponentDefinition<T[K]> }
   ) {
      return await component_add_multiple_direct(
         this.z_$resource_world,
         //
         this.z_$allocator,
         //
         this.z_$resource_archetype_map,
         this.z_$resource_entity_timeline,
         this.z_$resource_reactive_registry,
         this.z_$resource_deleted_entities,
         this.z_$resource_component_entities,
         this.z_$resource_component_last_write_tick,
         this.z_$resource_world_tick,
         this.z_$resource_history_policy,
         this.z_$resource_component_history,
         this.z_$resource_global_version,
         //
         this.z_$w_component_added,
         this.z_$w_component_removed,
         //
         entity,
         component_definitions
      );
   }

   component_remove_multiple_defer(
      entity: EntityId,
      component_ctors: ComponentConstructor[]
   ) {
      return component_remove_multiple_defer(
         this.z_$resource_command_buffer,
         //
         entity,
         component_ctors
      );
   }

   async component_remove_multiple_direct(
      entity: EntityId,
      component_ctors_to_remove: ComponentConstructor[],
   ) {
      return component_remove_multiple_direct(
         this.z_$resource_world,
         //
         this.z_$allocator,
         // 
         this.z_$resource_archetype_map,
         this.z_$resource_entity_timeline,
         this.z_$resource_reactive_registry,
         this.z_$resource_deleted_entities,
         this.z_$resource_component_entities,
         this.z_$resource_component_last_write_tick,
         this.z_$resource_world_tick,
         this.z_$resource_history_policy,
         this.z_$resource_component_history,
         this.z_$resource_global_version,
         //
         this.z_$w_component_removed,
         //
         entity,
         component_ctors_to_remove
      );
   }

   component_validate_dependencies(
      final_names: Set<number>,
      dependencies?: ComponentDependencies,
      entity_id?: EntityId
   ) {
      return component_validate_dependencies(
         final_names,
         dependencies,
         entity_id
      );
   }

   component_is_registered(
      ctor: ComponentConstructor
   ) {
      return component_is_registered(
         this.z_$resource_component_entities,
         //
         ctor
      );
   }

   component_construct<C extends ComponentConstructor>(
      ctor: C,
      initializer?: ComponentInitializer<InstanceType<C>>
   ): InstanceType<C> {
      return component_construct(
         this.z_$allocator,
         //
         ctor,
         initializer,
         //
         undefined,
         undefined
      );
   }

   component_get_all<CC extends ComponentConstructor[]>(
      entity_id: EntityId
   ): {
         [K in keyof CC]: InstanceType<CC[K]> | undefined
      } {
      return component_get_all(
         this.z_$allocator,
         //
         this.z_$resource_archetype_map,
         this.z_$resource_entity_timeline,
         //
         entity_id
      );
   }

   component_view<CC extends ComponentConstructor[]>(
      components: (ComponentConstructor | QueryRequest)[],
      options: IViewOptions = {}
   ): IterableIterator<
      [
         EntityId,
         {
            [K in keyof CC]: InstanceType<CC[K]>;
         }
      ]
   > {
      return component_view(
         this.z_$allocator,
         //
         this.z_$resource_archetype_map,
         this.z_$resource_entity_timeline,
         this.z_$resource_query_cache,
         this.z_$resource_reactive_registry,
         this.z_$resource_entity_allocator,
         //
         components,
         options
      );
   }

   component_each<CC extends ComponentConstructor[]>(
      components: (ComponentConstructor | QueryRequest)[],
      callback: (
         entity_id: EntityId,
         ...components: { [K in keyof CC]: InstanceType<CC[K]> }
      ) => void | boolean,
      options: IViewOptions = {}
   ): void {
      component_each(
         this.z_$allocator,
         //
         this.z_$resource_archetype_map,
         this.z_$resource_entity_timeline,
         this.z_$resource_query_cache,
         this.z_$resource_reactive_registry,
         this.z_$resource_entity_allocator,
         //
         components,
         callback,
         options
      );
   }

   async component_each_async<CC extends ComponentConstructor[]>(
      components: (ComponentConstructor | QueryRequest)[],
      callback: (
         entity_id: EntityId,
         ...components: { [K in keyof CC]: InstanceType<CC[K]> }
      ) => Promise<void | boolean> | void | boolean,
      options: IViewOptions = {}
   ): Promise<void> {
      await component_each_async(
         this.z_$allocator,
         //
         this.z_$resource_archetype_map,
         this.z_$resource_entity_timeline,
         this.z_$resource_query_cache,
         this.z_$resource_reactive_registry,
         this.z_$resource_entity_allocator,
         //
         components,
         callback,
         options
      );
   }

   query_compile(
      components: (ComponentConstructor | QueryRequest)[],
      options: IViewOptions = {}
   ): void {
      const { is_reactive, cache_key } = resolve_query_context(
         this.z_$allocator,
         //
         this.z_$resource_archetype_map,
         this.z_$resource_entity_timeline,
         this.z_$resource_query_cache,
         this.z_$resource_reactive_registry,
         this.z_$resource_entity_allocator,
         //
         components,
         options
      );

      get_or_compile_query_function(
         cache_key,
         components,
         is_reactive,
         QueryMode.Batch,
         QueryTarget.Component,
         false
      );
   }

   state_in(state_id: number, value: number): boolean {
      return state_in(
         this.z_$resource_state_registry,
         //
         state_id,
         value)
         ;
   }

   state_just_entered(state_id: number, value: number): boolean {
      return state_just_entered(
         this.z_$resource_state_registry,
         this.z_$resource_world_tick,
         //
         state_id,
         value
      );
   }

   state_just_exited(state_id: number, value: number): boolean {
      return state_just_exited(
         this.z_$resource_state_registry,
         this.z_$resource_world_tick,
         //
         state_id,
         value
      );
   }

   state_set_defer(state_id: number, value: number): void {
      state_set_defer(
         this.z_$resource_command_buffer,
         //
         state_id,
         value
      );
   }

   state_set_direct(state_id: number, value: number): void {
      state_set_direct(
         this.z_$resource_state_registry,
         this.z_$resource_world_tick,
         //
         this.z_$w_state_changed,
         //
         state_id,
         value
      );
   }

   event_get_writer<T extends object>(
      event_ctor: new () => T,
      schedule: Schedule
   ): IEventWriter<T> {
      this.z_$event_known_types.add(event_ctor);

      const event_id = get_event_id(event_ctor as EventConstructor);
      const cache_key = `${event_id}:${schedule}`;

      let writer = this.z_$event_writer_cache.get(cache_key);

      if (writer) {
         return writer;
      }

      let channels: Map<number, any[]>;

      if (is_fixed_schedule(schedule)) {
         channels = this.z_$event_channels_fixed;
      } else {
         channels = this.z_$event_channels_render;
      }

      writer = {
         send: (event_data: EventInput<T>) => {
            if (!channels.has(event_id)) {
               channels.set(event_id, []);
            }

            const instance = this.event_create_instance(event_ctor, event_data);

            channels.get(event_id)!.push(instance);
         }
      };

      this.z_$event_writer_cache.set(cache_key, writer);

      return writer;
   }

   // TODO: operations for events instead of inlined?
   event_get_reader<T extends object>(
      event_ctor: new () => T
   ): EventReader<T> {
      const event_id = get_event_id(event_ctor as EventConstructor);
      const schedule = this.z_$resource_current_schedule.data ?? Schedule.FixedUpdateFlush;

      let buffer: EventBuffer | undefined;

      if (is_fixed_schedule(schedule)) {
         buffer = this.z_$resource_event_cache_fixed.get(event_id);
      } else {
         buffer = this.z_$resource_event_cache_render.get(event_id);
      }

      const prev = buffer?.prev;
      const current = buffer?.current;

      const reader = {
         [Symbol.iterator]: function* () {
            if (prev) {
               yield* prev;
            }

            if (current) {
               yield* current;
            }
         },
         length: () => (prev?.length ?? 0) + (current?.length ?? 0),
         is_empty: () => ((prev?.length ?? 0) + (current?.length ?? 0)) === 0
      };

      return reader as unknown as EventReader<T>;
   }

   event_drain_channel_fixed<T extends object>(
      event_ctor: new () => T
   ): Readonly<T>[] {
      const event_id = get_event_id(event_ctor as EventConstructor);

      const channel = this.z_$event_channels_fixed.get(event_id);

      if (channel) {
         const events = [...channel];
         this.z_$event_channels_fixed.set(event_id, []);

         return events;
      }

      return [];
   }

   event_drain_channel_render<T extends object>(
      event_ctor: new () => T
   ): Readonly<T>[] {
      const event_id = get_event_id(event_ctor as EventConstructor);

      const channel = this.z_$event_channels_render.get(event_id);

      if (channel) {
         const events = [...channel];
         this.z_$event_channels_render.set(event_id, []);

         return events;
      }

      return [];
   }

   event_clear_all_channels(): void {
      this.z_$event_channels_fixed.clear();
      this.z_$event_channels_render.clear();
   }

   event_get_known_types() {
      return this.z_$event_known_types.values() as ReturnType<IWorldStorageBackend['event_get_known_types']>;
   }

   event_create_instance<T extends object>(
      event_ctor: new () => T,
      input: EventInput<T>
   ): T {
      let instance: T;

      instance = this.z_$allocator.create(event_ctor as new (...args: any[]) => IView) as T;

      Object.assign(instance, input);

      return instance;
   }

   /**
    * @internal
    */
   z_$create_smart_writer<T extends object>(
      event_ctor: new (...args: any[]) => T
   ): IEventWriter<T> {
      this.z_$event_known_types.add(event_ctor);

      const event_id = get_event_id(event_ctor as EventConstructor);

      return {
         send: (event_data: EventInput<T>) => {
            const schedule = this.z_$resource_current_schedule?.data ?? Schedule.FixedUpdateFlush;

            let channels: Map<number, any[]>;

            if (is_fixed_schedule(schedule)) {
               channels = this.z_$event_channels_fixed;
            } else {
               channels = this.z_$event_channels_render;
            }

            if (!channels.has(event_id)) {
               channels.set(event_id, []);
            }

            const instance = this.event_create_instance(event_ctor, event_data);

            channels.get(event_id)!.push(instance);
         }
      };
   }

   get_allocator() {
      return this.z_$allocator;
   }

   async restore(snapshot: ArrayBufferLike): Promise<void> {
      if (snapshot.byteLength !== this.z_$buffer.byteLength) {
         throw new Error(`snapshot size mismatch. expected ${this.z_$buffer.byteLength}, got ${snapshot.byteLength}`);
      }

      new Uint8Array(this.z_$buffer).set(new Uint8Array(snapshot));
   }

   snapshot(): ArrayBufferLike {
      const snapshot = new Uint8Array(this.z_$buffer.byteLength);
      snapshot.set(new Uint8Array(this.z_$buffer));

      return snapshot.buffer;
   }

   /// #if RUNTIME_GUERRERO_DEBUG_SCHEMA
   inspect_component<C extends Component>(
      inspector: IViewInspector,
      //
      entity_id: EntityId,
      component_ctor: ComponentConstructor<C>,
      options?: InspectionOptions
   ): InspectedNode | undefined {
      const comp = this.component_get(entity_id, component_ctor);

      if (!comp) {
         return;
      }

      const schema = (component_ctor as unknown as Component).z_$schema;

      return inspector.inspect(
         this.z_$allocator,
         //
         this.z_$buffer,
         comp.z_$byte_offset,
         //
         schema,
         //
         options
      );
   }

   inspect_resource<R extends Resource>(
      inspector: IViewInspector,
      //
      resource_ctor: ResourceConstructor<R>,
      options?: InspectionOptions
   ): InspectedNode | undefined {
      const res = this.z_$resource_world.storage.get(resource_ctor);

      if (!res) {
         return;
      }

      const schema = (resource_ctor as unknown as Resource).z_$schema;

      return inspector.inspect(
         this.z_$allocator,
         //
         this.z_$buffer,
         res.z_$byte_offset,
         //
         schema,
         //
         options
      );
   }

   inspect_all(
      inspector: IViewInspector,
      //
      options?: InspectionOptions
   ): InspectedNode[] {
      /// #if IS_SAFETY_ENABLED
      return inspector.inspect_all_allocations(
         this.z_$allocator,
         //
         options
      );
      /// #else
      // @ts-expect-error
      return [];
      /// #endif
   }
   /// #endif
}