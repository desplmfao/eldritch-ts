'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/world.ts
 */

import { default_logger, Logger } from '@eldritch-engine/logger-core/logger';

import type { IWorld } from '@self/types/world';
import type { IWorldHistory, HistoryAccessor } from '@self/types/history';
import type { IWorldStorageBackend, IViewOptions, QueryRequest } from '@self/types/world_storage_backend';

import type { IStorage } from '@self/types/storage';
import { ENTITY_MAX_INDEX, type EntityId, type EntitySpawnDefinition } from '@self/types/entity';
import type { Plugin, PluginConstructor } from '@self/types/plugin';
import { type Component, type ComponentConstructor, type ComponentDependencies, type ComponentDefinition, MAX_COMPONENT_TYPES } from '@self/types/component';
import type { ResourceConstructor, ResourceDefinition } from '@self/types/resource';
import { Schedule, TickGroup } from '@self/types/schedule';

import { ResourceCommandBuffer } from '@self/ecs/resources/command_buffer';
import { ResourceRelationshipRegistry } from '@self/ecs/resources/relationship';
import { ResourceLoopControl } from '@self/ecs/resources/loop_control';
import { ResourceEntityAllocator } from '@self/ecs/resources/entity_allocator';

import {
   ResourceComponentEntities,
   ResourceComponentLastWriteTick,
   ResourceDeltaTimeLogical,
   ResourceDeltaTimeLogicalReal,
   ResourceDeltaTimeRender,
   ResourceDeltaTimeRenderReal,
   ResourceEntitiesDeleted,
   ResourceSystemLastWriteTick,
   ResourceWorldTick,
   ResourceCurrentSchedule,
   ResourceStateRegistry
} from '@self/ecs/resources/core';

import {
   ResourceHistoryPolicy,
   ResourceComponentHistory,
   ResourceGlobalVersion
} from '@self/ecs/resources/history';

import {
   add_plugin,
   add_plugins
} from '@self/operations/plugin';

import {
   scheduler_cleanup,
   scheduler_initialize,
   scheduler_run,
   scheduler_stop,
   scheduler_tick,
   scheduler_update
} from '@self/operations/scheduler';

import {
   history_configure_component,
   history_configure_entity,
   history_create_accessor
} from '@self/operations/history';

import { Storage } from '@self/storage';
import { MasterScheduler } from '@self/scheduler_master';
import { IS_WORKER } from '@self/thread';

export class WorldHistory implements IWorldHistory {
   z_$world: World;

   constructor(world: World) {
      this.z_$world = world;
   }

   get_accessor<C extends Component>(
      ctor: ComponentConstructor<C>
   ): HistoryAccessor<C> | undefined {
      return history_create_accessor(
         this.z_$world.z_$resource_component_history,
         this.z_$world.z_$resource_world_tick,
         //
         ctor
      );
   }

   configure_component(
      ctor: ComponentConstructor,
      depth: number
   ): void {
      history_configure_component(
         this.z_$world.z_$resource_history_policy,
         this.z_$world.z_$resource_component_history,
         //
         ctor,
         depth
      );
   }

   configure_entity(
      entity: EntityId,
      ctor: ComponentConstructor,
      depth: number
   ): void {
      history_configure_entity(
         this.z_$world.z_$resource_history_policy,
         //
         entity,
         ctor,
         depth
      );
   }
}

export class World implements IWorld {
   initialized: boolean = false;

   storage: IStorage = new Storage();
   plugins: Map<PluginConstructor, Plugin> = new Map();

   master_scheduler!: MasterScheduler;

   storage_backend: IWorldStorageBackend;
   history: IWorldHistory;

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

   constructor(
      options: {
         /** */
         storage_backend: IWorldStorageBackend,
         /** */
         logger_options?: Logger['options'];
      }
   ) {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      this.storage_backend = options.storage_backend;

      if (options?.logger_options) {
         default_logger.options = {
            ...default_logger.options,
            ...options.logger_options
         };
      }

      logger.trace(`initializing world... (is_worker: ${IS_WORKER})`);

      this.storage_backend.initialize?.(this);

      this.z_$resource_loop_control = this.storage.get(ResourceLoopControl)!;
      this.z_$resource_delta_time_logical = this.storage.get(ResourceDeltaTimeLogical)!;
      this.z_$resource_delta_time_logical_real = this.storage.get(ResourceDeltaTimeLogicalReal)!;
      this.z_$resource_delta_time_render = this.storage.get(ResourceDeltaTimeRender)!;
      this.z_$resource_delta_time_render_real = this.storage.get(ResourceDeltaTimeRenderReal)!;
      this.z_$resource_command_buffer = this.storage.get(ResourceCommandBuffer)!;
      this.z_$resource_relationship_registry = this.storage.get(ResourceRelationshipRegistry)!;
      this.z_$resource_entity_allocator = this.storage.get(ResourceEntityAllocator)!;
      this.z_$resource_deleted_entities = this.storage.get(ResourceEntitiesDeleted)!;
      this.z_$resource_component_entities = this.storage.get(ResourceComponentEntities)!;
      this.z_$resource_component_last_write_tick = this.storage.get(ResourceComponentLastWriteTick)!;
      this.z_$resource_system_last_write_tick = this.storage.get(ResourceSystemLastWriteTick)!;
      this.z_$resource_world_tick = this.storage.get(ResourceWorldTick)!;
      this.z_$resource_current_schedule = this.storage.get(ResourceCurrentSchedule)!;
      this.z_$resource_history_policy = this.storage.get(ResourceHistoryPolicy)!;
      this.z_$resource_component_history = this.storage.get(ResourceComponentHistory)!;
      this.z_$resource_global_version = this.storage.get(ResourceGlobalVersion)!;
      this.z_$resource_state_registry = this.storage.get(ResourceStateRegistry)!;

      this.master_scheduler = new MasterScheduler(this);
      this.history = new WorldHistory(this);

      this.z_$resource_entity_allocator.generations.length = ENTITY_MAX_INDEX + 1;
      this.z_$resource_component_last_write_tick.data.length = MAX_COMPONENT_TYPES;
      this.z_$resource_history_policy.component_policies.length = MAX_COMPONENT_TYPES;
   }

   get id_generator() {
      const alloc = this.z_$resource_entity_allocator;

      return {
         next: () => ({
            value: alloc.allocate(),
            done: false
         }),
         [Symbol.iterator]: function* () {
            while (true) {
               yield alloc.allocate();
            }
         }
      };
   }

   async add_plugin(
      plugin: Plugin
   ) {
      return await add_plugin(
         this,
         //
         plugin
      );
   }

   async add_plugins(
      plugins_tuple: (Plugin | Plugin[])[]
   ) {
      return await add_plugins(
         this,
         //
         plugins_tuple
      );
   }

   resource_add_defer(definition: ResourceDefinition) {
      this.storage_backend.resource_add_defer(definition);
   }

   resource_add_direct(
      definition: ResourceDefinition,
      options?: {
         skip_mutation?: boolean;
      }
   ) {
      this.storage_backend.resource_add_direct(definition, options);
   }

   resource_remove_defer(resource_ctor: ResourceConstructor) {
      this.storage_backend.resource_remove_defer(resource_ctor);
   }

   resource_remove_direct(resource_ctor: ResourceConstructor): boolean {
      return this.storage_backend.resource_remove_direct(resource_ctor);
   }

   entity_spawn_defer<T extends Component[]>(
      definition: EntitySpawnDefinition<T>
   ) {
      return this.storage_backend.entity_spawn_defer(
         definition
      );
   }

   async entity_spawn_direct<T extends Component[]>(
      definition: EntitySpawnDefinition<T>,
      parent_id?: EntityId
   ) {
      return await this.storage_backend.entity_spawn_direct(
         definition,
         parent_id
      );
   }

   async entity_create_direct() {
      return await this.storage_backend.entity_create_direct();
   }

   entity_delete_defer(
      entity: EntityId
   ) {
      return this.storage_backend.entity_delete_defer(
         entity
      );
   }

   async entity_delete_multiple_direct(
      entities_to_delete: EntityId[]
   ) {
      return await this.storage_backend.entity_delete_multiple_direct(
         entities_to_delete
      );
   }

   async entity_delete_direct(
      entity_id: EntityId,
      visited_during_delete: Set<EntityId> = new Set()
   ) {
      return await this.storage_backend.entity_delete_direct(
         entity_id,
         visited_during_delete
      );
   }

   entity_find_direct(
      component_ctors: ComponentConstructor[]
   ) {
      return this.storage_backend.entity_find_direct(
         component_ctors
      );
   }

   entity_find_multiple_direct(
      component_ctors: ComponentConstructor[]
   ) {
      return this.storage_backend.entity_find_multiple_direct(
         component_ctors
      );
   }

   entity_is_alive(
      entity_id: EntityId
   ) {
      return this.storage_backend.entity_is_alive(
         entity_id
      );
   }

   entity_parent_get(
      child_id: EntityId
   ) {
      return this.storage_backend.entity_parent_get(
         child_id
      );
   }

   entity_children_get(
      parent_id: EntityId
   ) {
      return this.storage_backend.entity_children_get(
         parent_id
      );
   }

   async entity_parent_set_direct(
      child_id: EntityId,
      parent_id?: EntityId
   ) {
      return await this.storage_backend.entity_parent_set_direct(
         child_id,
         parent_id
      );
   }

   entity_view(
      options: IViewOptions = {}
   ): IterableIterator<EntityId> {
      return this.storage_backend.entity_view(
         options
      );
   }

   entity_each(
      callback: (entity_id: EntityId) => void | boolean,
      options: IViewOptions = {}
   ): void {
      this.storage_backend.entity_each(
         callback,
         //
         options
      );
   }

   async entity_each_async(
      callback: (entity_id: EntityId) => Promise<void | boolean> | void | boolean,
      options: IViewOptions = {}
   ): Promise<void> {
      await this.storage_backend.entity_each_async(
         callback,
         //
         options
      );
   }

   component_has(
      entity_id: EntityId,
      component_ctor: ComponentConstructor
   ) {
      return this.storage_backend.component_has(
         entity_id,
         component_ctor
      );
   }

   component_has_multiple(
      entity_id: EntityId,
      component_ctors: ComponentConstructor[]
   ) {
      return this.storage_backend.component_has_multiple(
         entity_id,
         component_ctors
      );
   }

   component_get<C extends ComponentConstructor>(
      entity_id: EntityId,
      component_ctor: C
   ): InstanceType<C> | undefined {
      return this.storage_backend.component_get(
         entity_id,
         component_ctor as unknown as ComponentConstructor<InstanceType<C>>
      );
   }

   component_get_multiple<CC extends ComponentConstructor[]>(
      entity_id: EntityId,
      component_ctors: [...CC]
   ): {
         [K in keyof CC]: InstanceType<CC[K]> | undefined
      } {
      return this.storage_backend.component_get_multiple<{
         [K in keyof CC]: InstanceType<CC[K]>
      }>(
         entity_id,
         component_ctors
      );
   }

   component_add_multiple_defer<T extends Component[]>(
      entity: EntityId,
      component_definitions: {
         [K in keyof T]: ComponentDefinition<T[K]>
      }
   ) {
      return this.storage_backend.component_add_multiple_defer(
         entity,
         component_definitions
      );
   }

   async component_add_multiple_direct<T extends Component[]>(
      entity: EntityId,
      component_definitions: {
         [K in keyof T]: ComponentDefinition<T[K]>
      }
   ) {
      return await this.storage_backend.component_add_multiple_direct(
         entity,
         component_definitions
      );
   }

   component_remove_multiple_defer(
      entity: EntityId,
      component_ctors: ComponentConstructor[]
   ) {
      return this.storage_backend.component_remove_multiple_defer(
         entity,
         component_ctors
      );
   }

   async component_remove_multiple_direct(
      entity: EntityId,
      component_ctors_to_remove: ComponentConstructor[],
   ) {
      return this.storage_backend.component_remove_multiple_direct(
         entity,
         component_ctors_to_remove
      );
   }

   component_validate_dependencies(
      final_names: Set<number>,
      dependencies?: ComponentDependencies,
      entity_id?: EntityId
   ) {
      return this.storage_backend.component_validate_dependencies(
         final_names,
         dependencies,
         entity_id
      );
   }

   component_is_registered(
      ctor: ComponentConstructor
   ) {
      return this.storage_backend.component_is_registered(
         ctor
      );
   }

   component_get_all<CC extends ComponentConstructor[]>(
      entity_id: EntityId
   ): {
         [K in keyof CC]: InstanceType<CC[K]> | undefined
      } {
      return this.storage_backend.component_get_all<CC>(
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
      return this.storage_backend.component_view(
         components,
         options
      );
   }

   component_each<CC extends ComponentConstructor[]>(
      components: (ComponentConstructor | QueryRequest)[],
      callback: (entity_id: EntityId, ...components: { [K in keyof CC]: InstanceType<CC[K]> }) => void | boolean,
      options: IViewOptions = {}
   ): void {
      this.storage_backend.component_each(
         components,
         callback,
         options
      );
   }

   async component_each_async<CC extends ComponentConstructor[]>(
      components: (ComponentConstructor | QueryRequest)[],
      callback: (entity_id: EntityId, ...components: { [K in keyof CC]: InstanceType<CC[K]> }) => Promise<void | boolean> | void | boolean,
      options: IViewOptions = {}
   ): Promise<void> {
      await this.storage_backend.component_each_async(
         components,
         callback,
         options
      );
   }

   state_in(
      state_id: number,
      value: number
   ): boolean {
      return this.storage_backend.state_in(
         state_id,
         value
      );
   }

   state_just_entered(
      state_id: number,
      value: number
   ): boolean {
      return this.storage_backend.state_just_entered(
         state_id,
         value
      );
   }

   state_just_exited(
      state_id: number,
      value: number
   ): boolean {
      return this.storage_backend.state_just_exited(
         state_id,
         value
      );
   }

   state_set_defer(
      state_id: number,
      value: number
   ): void {
      this.storage_backend.state_set_defer(
         state_id,
         value
      );
   }

   state_set_direct(
      state_id: number,
      value: number
   ): void {
      this.storage_backend.state_set_direct(
         state_id,
         value
      );
   }

   async initialize() {
      await this.storage_backend.in_scheduler_initialize?.(this);

      return scheduler_initialize(
         this,
         //
         this.z_$resource_loop_control
      );
   }

   // TODO: figure this out with the new no reflection codegen
   async prewarm_queries() {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      logger.trace('starting query prewarming...');

      let count = 0;

      /*
      for (const plugin of this.plugins.values()) {
         const unique_systems = plugin.scheduler.get_all_unique_systems();

         for (const system of unique_systems) {
            const update_metadata = get_injection_metadata(system, 'update');

            if (update_metadata.size > 0) {
               for (const injection of update_metadata.values()) {
                  this.storage_backend.query_compile(requests, options);

                  count++;
               }
            }
         }
      }
      */

      logger.trace(`prewarmed ${count} queries`);
   }

   async tick(
      target?: Schedule | TickGroup,
      delta_time?: number,
      real_delta_time?: number
   ) {
      return scheduler_tick(
         this,
         //
         this.z_$resource_world_tick,
         this.z_$resource_current_schedule,
         this.z_$resource_loop_control,
         //
         target,
         delta_time,
         real_delta_time
      );
   }

   async update(
      schedule: Schedule,
      delta_time?: number,
      real_delta_time?: number
   ) {
      return scheduler_update(
         this,
         //
         this.z_$resource_system_last_write_tick,
         this.z_$resource_component_last_write_tick,
         this.z_$resource_world_tick,
         this.z_$resource_delta_time_logical,
         this.z_$resource_delta_time_logical_real,
         this.z_$resource_delta_time_render,
         this.z_$resource_delta_time_render_real,
         this.z_$resource_current_schedule,
         // 
         schedule,
         delta_time,
         real_delta_time
      );
   }

   async run() {
      return await scheduler_run(
         this,
         //
         this.storage.get(ResourceLoopControl)!
      );
   }

   async stop() {
      return await scheduler_stop(
         this.storage.get(ResourceLoopControl)!
      );
   }

   async cleanup() {
      await this.storage_backend.in_scheduler_cleanup?.(this);

      return scheduler_cleanup(
         this
      );
   }
}