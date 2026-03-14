'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/types/world.ts
 */

import type { MasterScheduler } from '@self/scheduler_master';

import type { IWorldStorageBackend, IViewOptions, QueryRequest } from '@self/types/world_storage_backend';

import type { IStorage } from '@self/types/storage';
import type { EntityId, EntitySpawnDefinition } from '@self/types/entity';
import type { Plugin, PluginConstructor } from '@self/types/plugin';
import type { Component, ComponentConstructor, ComponentDependencies, ComponentDefinition } from '@self/types/component';
import type { ResourceConstructor, ResourceDefinition } from '@self/types/resource';
import type { IWorldHistory } from '@self/types/history';
import type { Schedule, TickGroup } from '@self/types/schedule';

export interface IWorld {
   /**
    * indicates whether the world has completed its initialization phase
    * 
    * systems should generally not check this, it is for the engine loop internals
    *
    * exposed for advanced use cases
    */
   initialized: boolean;

   /**
    * a generator yielding new unique entity ids
    * 
    * primarily used internally by the storage backend
    * 
    * exposed for advanced use cases
    */
   readonly id_generator: IterableIterator<EntityId>;

   /**
    * the master scheduler responsible for building system graphs and execution plans
    */
   readonly master_scheduler: MasterScheduler;

   /**
    * map of all registered plugins, keyed by their constructor
    */
   readonly plugins: Map<PluginConstructor, Plugin>;

   /**
    * raw storage container for global resources
    */
   readonly storage: IStorage;

   /**
    * the underlying storage backend handling entity composition
    */
   readonly storage_backend: IWorldStorageBackend;

   /**
    * access to the component history api for time travel and rollback features
    */
   readonly history: IWorldHistory;

   /**
    * adds a plugin to the world
    *
    * checks dependencies and calls the plugin's `build` method
    *
    * plugins are built immediately upon being added
    *
    * @param plugin - an instance of the plugin to add
    *
    * @throws if a required dependency plugin is missing or if the plugin's `build` method throws an error
    */
   add_plugin(
      plugin: Plugin
   ): Promise<boolean>;

   /**
    * adds multiple plugins to the world sequentially
    * 
    * stops adding plugins if any single plugin fails to add or build
    *
    * @param plugins - an array of plugin instances to add
    * 
    * @throws if any plugin fails to add (see {@link add_plugin})
    */
   add_plugins(
      plugins: Plugin[]
   ): Promise<void>;

   /**
    * defers adding a resource until the next flush cycle
    * 
    * use this within systems to avoid modifying the world structure during iteration
    *
    * @param definition a tuple containing the Resource constructor and its initial values
    */
   resource_add_defer(definition: ResourceDefinition): void;

   /**
    * adds a resource immediately
    * 
    * **warning**: changing world structure during a system update can de-optimize queries
    *
    * @param definition a tuple containing the Resource constructor and its initial values
    * @param options optional configuration for the addition
    */
   resource_add_direct(definition: ResourceDefinition, options?: { skip_mutation?: boolean; }): void;

   /**
    * defers removing a resource until the next flush cycle
    *
    * @param resource_ctor the constructor of the resource to remove
    */
   resource_remove_defer(resource_ctor: ResourceConstructor): void;

   /**
    * removes a resource immediately
    *
    * @param resource_ctor the constructor of the resource to remove
    */
   resource_remove_direct(resource_ctor: ResourceConstructor): boolean;

   /**
    * defers spawning an entity and its entire hierarchy from a single recursive definition
    *
    * the entity will be created at the end of the current schedule phase (during the next flush cycle)
    *
    * @param definition a recursive `EntitySpawnDefinition` object describing the entity and its children
    */
   entity_spawn_defer<T extends Component[]>(definition: EntitySpawnDefinition<T>): void;

   /**
    * **only call this during initialization schedules or outside the main game loop** 
    *
    * creates an entity and its entire hierarchy from a single recursive definition immediately, bypassing the command buffer
    *
    * calling during `Update` or `FixedUpdate` can lead to inconsistencies. use `entity_spawn_defer` for spawning during the main loop
    *
    * @param definition a recursive `EntitySpawnDefinition` object describing the entity and its children
    * 
    * @returns the `EntityId` of the root entity spawned from the definition
    */
   entity_spawn_direct<T extends Component[]>(
      definition: EntitySpawnDefinition<T>,
      parent_id?: EntityId
   ): Promise<EntityId>;

   /**
    * creates an empty entity immediately, bypassing the command buffer
    *
    * updates the entity's archetype and notifies the 'entity_created' event
    * 
    * intended for setup phases or specific internal use cases. use `defer_create_entity` within systems
    */
   entity_create_direct(): Promise<EntityId>;

   /**
    * defers deleting an entity until the next flush cycle
    * 
    * @param entity the id of the entity to delete
    */
   entity_delete_defer(
      entity: EntityId
   ): void;

   /**
    * deletes multiple entities immediately, bypassing the command buffer
    * 
    * handles archetype removal, component cleanup, relationship updates (if applicable), and notifies 'entity_deleted' for each successfully deleted entity
    * 
    * includes recursive deletion for children if the parent-child relationship is configured with `linked_spawn: true`
    *
    * use `entity_delete_defer` within systems during updates
    * 
    * @param entities_to_delete - an array of entity ids to delete
    */
   entity_delete_multiple_direct(
      entities_to_delete: EntityId[]
   ): Promise<Map<EntityId, boolean>>;

   /**
    * deletes a single entity immediately, bypassing the command buffer
    * 
    * handles archetype removal, component cleanup, relationship updates (if applicable), and notifies 'entity_deleted'
    * 
    * includes recursive deletion for children if the parent-child relationship is configured with `linked_spawn: true`
    *
    * use `entity_delete_defer` within systems during updates
    * 
    * @param entity_id - the id of the entity to delete
    * @param visited_during_delete - (internal) used to detect cycles during recursive deletion
    */
   entity_delete_direct(
      entity_id: EntityId,
      visited_during_delete?: Set<EntityId>
   ): Promise<boolean>;

   /**
    * finds the id of the *first* entity that has *all* the specified components
    * 
    * checks archetypes for efficiency
    *
    * @param component_ctors - an array of component constructors required
    */
   entity_find_direct(
      component_ctors: ComponentConstructor[]
   ): EntityId | undefined;

   /**
    * finds the ids of *all* entities that have *all* the specified components
    *
    * @param component_ctors - an array of component constructors required
    */
   entity_find_multiple_direct(
      component_ctors: ComponentConstructor[]
   ): Set<EntityId>;

   /**
    * checks if an entity id points to a currently valid, living entity
    *
    * @param entity_id - the id of the entity
    */
   entity_is_alive(
      entity_id: EntityId
   ): boolean;

   /**
    * gets the parent entity id of a given child entity, if it has one (via `ComponentChildOf`)
    *
    * @param child_id - the id of the child entity
    */
   entity_parent_get(
      child_id: EntityId
   ): EntityId | undefined;

   /**
    * gets an array of direct child entity ids for a given parent entity (via `ComponentChildren`)
    *
    * @param parent_id - the id of the parent entity
    */
   entity_children_get(
      parent_id: EntityId
   ): EntityId[];

   /**
    * sets the parent of an entity immediately, bypassing the command buffer
    * 
    * adds/updates `ComponentChildOf` on the child, also triggers events that cause `ComponentChildren` on parents to be updated automatically by event handlers
    *
    * use deferred commands or manage relationships via component add/remove within systems
    * 
    * @param child_id - the id of the entity to set the parent for
    * @param parent_id - the id of the new parent entity, or nothing to remove the parent
    */
   entity_parent_set_direct(
      child_id: EntityId,
      parent_id?: EntityId
   ): Promise<boolean>;

   /**
    * creates a 'view' of entity ids that possess a specific set of components, optionally filtering further based on the presence or absence of other components
    *
    * this is a more performant alternative to `component_view` when you only need to know which entities match, without needing their component data
    * 
    * @param options - optional filters for components that must be present (`with`) or must be absent (`without`)
    */
   entity_view(
      options?: IViewOptions
   ): IterableIterator<EntityId>;

   /** callback-based iteration for entity ids to avoid iterator allocation */
   entity_each(
      callback: (entity_id: EntityId) => void | boolean,
      options?: IViewOptions
   ): void;

   /** asynchronous callback-based iteration for entity ids */
   entity_each_async(
      callback: (entity_id: EntityId) => Promise<void | boolean> | void | boolean,
      options?: IViewOptions
   ): Promise<void>;

   /**
    * checks if an entity has a specific component
    *
    * @param entity_id - the id of the entity
    * @param component_ctor - the constructor of the component to check for
    */
   component_has(
      entity_id: EntityId,
      component_ctor: ComponentConstructor
   ): boolean;

   /**
    * checks if an entity has a specific components
    *
    * @param entity_id - the id of the entity
    * @param component_ctors - the constructors of the components to check for
    */
   component_has_multiple(
      entity_id: EntityId,
      component_ctors: ComponentConstructor[]
   ): boolean[];

   /**
    * retrieves a single component instance for a given entity, if it exists and the entity is alive
    *
    * @template C - the type of the component
    *
    * @param entity_id - the id of the entity
    * @param component_ctor - the constructor of the component to retrieve
    */
   component_get<C extends ComponentConstructor>(
      entity_id: EntityId,
      component_ctor: C
   ): InstanceType<C> | undefined;

   /**
    * retrieves multiple specific component instances for a given entity
    *
    * @template CC - a tuple of Component constructors
    * 
    * @param entity_id - the id of the entity
    * @param component_ctors - an array of component constructors to retrieve
    * 
    * @returns an array with the same length and order as the requested components, containing the component instance or nothing if the entity doesn't have it
    */
   component_get_multiple<CC extends ComponentConstructor[]>(
      entity_id: EntityId,
      component_ctors: [...CC]
   ): {
         [K in keyof CC]: InstanceType<CC[K]> | undefined
      };

   /**
    * defers adding multiple components to an entity until the next flush cycle
    * 
    * @param entity - the id of the entity to modify
    * @param component_definitions - an array of [Constructor, InitialValues] tuples
    */
   component_add_multiple_defer<T extends Component[]>(
      entity: EntityId,
      component_definitions: {
         [K in keyof T]: ComponentDefinition<T[K]>
      }
   ): void;

   /**
    * adds components to an entity immediately, bypassing the command buffer
    * 
    * validates component dependencies, updates the entity's archetype, stores component state for change detection, and notifies 'component_added'
    * 
    * if a component of the same type already exists, it will be overwritten, triggering 'component_removed' for the old instance before 'component_added' for the new one
    * 
    * relationship components (`ComponentChildOf` etc.) trigger automatic updates on the target entity
    *
    * use `component_add_multiple_defer` within systems during updates
    * 
    * @param entity - the target entity id
    * @param component_definitions - an array of component definitions to add
    * 
    * @throws if dependency validation fails
    */
   component_add_multiple_direct<T extends Component[]>(
      entity: EntityId,
      component_definitions: {
         [K in keyof T]: ComponentDefinition<T[K]>
      }
   ): Promise<boolean>;

   /**
    * defers removing multiple components from an entity until the next flush cycle
    * 
    * @param entity - the id of the entity to modify
    * @param component_ctors - an array of Component constructors to remove
    */
   component_remove_multiple_defer(
      entity: EntityId,
      component_ctors: ComponentConstructor[]
   ): void;

   /**
    * removes components from an entity immediately, bypassing the command buffer
    * 
    * validates that no *remaining* components depend on the ones being removed
    * updates the entity's archetype, removes component state from change tracking, and notifies 'component_removed' for each successfully removed component instance
    * 
    * removing relationship components triggers automatic updates on the target entity
    *
    * use `component_remove_multiple_defer` within systems during updates
    * 
    * @param entity - the target entity id
    * @param component_ctors_to_remove - an array of component constructors to remove
    * 
    * @throws if a remaining component depends on a component being removed
    */
   component_remove_multiple_direct(
      entity: EntityId,
      component_ctors_to_remove: ComponentConstructor[],
   ): Promise<boolean>;

   /**
    * verifies that all dependencies for a component are present on an entity
    * 
    * mostly used internally by the backend
    */
   component_validate_dependencies(
      final_names: Set<number>,
      dependencies?: ComponentDependencies,
      entity_id?: EntityId
   ): void;

   /**
    * checks if a component type has been added to *any* active entity in the world
    *
    * @param ctor - the component constructor to check
    */
   component_is_registered(
      ctor: ComponentConstructor
   ): boolean;

   /**
    * retrieves all component instances for a given entity
    *
    * @param entity_id the id of the entity
    */
   component_get_all<CC extends ComponentConstructor[]>(
      entity_id: EntityId
   ): {
         [K in keyof CC]: InstanceType<CC[K]> | undefined
      };

   /**
    * creates a 'view' of entities that possess a specific set of components, optionally filtering further based on the presence or absence of other components
    *
    * leverages archetypes and query caching for performance
    *
    * yields tuples of `[EntityId, [ComponentA, ComponentB, ...]]`, providing direct access to the requested component instances
    *
    * @template CC - an array tuple type representing the required component names
    *
    * @param components - an array of component constructors or QueryRequest objects
    * @param options - optional filters:
    *   - `with`: components that must be present
    *   - `without`: components that must be absent
    *   - `optional`: components that are in `component_names` but are not required for an entity to match. if missing, `undefined` is returned in the result tuple
    */
   component_view<CC extends ComponentConstructor[]>(
      components: (ComponentConstructor | QueryRequest)[],
      options?: IViewOptions
   ): IterableIterator<
      [
         EntityId,
         {
            [K in keyof CC]: InstanceType<CC[K]>;
         }
      ]
   >;

   /** callback-based iteration for component data to avoid iterator allocation */
   component_each<CC extends ComponentConstructor[]>(
      components: (ComponentConstructor | QueryRequest)[],
      callback: (
         entity_id: EntityId,
         ...components: { [K in keyof CC]: InstanceType<CC[K]> }
      ) => void | boolean,
      options?: IViewOptions
   ): void;

   /** asynchronous callback-based iteration for component data */
   component_each_async<CC extends ComponentConstructor[]>(
      components: (ComponentConstructor | QueryRequest)[],
      callback: (
         entity_id: EntityId,
         ...components: { [K in keyof CC]: InstanceType<CC[K]> }
      ) => Promise<void | boolean> | void | boolean,
      options?: IViewOptions
   ): Promise<void>;

   /**
    * checks if the world is currently in the specified state
    *
    * @param state_id the unique identifier for the state machine
    * @param value the numeric value of the state to check
    */
   state_in(state_id: number, value: number): boolean;

   /**
    * checks if the world just entered the specified state in the current tick
    *
    * @param state_id the unique identifier for the state machine
    * @param value the numeric value of the state to check
    */
   state_just_entered(state_id: number, value: number): boolean;

   /**
    * checks if the world just exited the specified state in the current tick
    *
    * @param state_id the unique identifier for the state machine
    * @param value the numeric value of the state to check
    */
   state_just_exited(state_id: number, value: number): boolean;

   /**
    * defers a state transition until the next flush cycle
    *
    * @param state_id the unique identifier for the state machine
    * @param value the numeric value of the state to check
    */
   state_set_defer(state_id: number, value: number): void;

   /**
    * immediately transitions the world to a new state
    *
    * @param state_id the unique identifier for the state machine
    * @param value the numeric value of the state to check
    */
   state_set_direct(state_id: number, value: number): void;

   /**
    * initializes the world and its systems
    * 
    * calls the `initialize` method on all unique registered systems within each plugin's scheduler
    *
    * @throws if any system initialization returns `false` or throws an error
    */
   initialize(): Promise<boolean>;

   /**
    * scans all registered systems for query injections and compiles their execution logic ahead of time
    * 
    * calling this after `initialize()` prevents jit compilation overhead during the first frame
    */
   prewarm_queries(): Promise<void>;

   /**
    * executes a sequence of systems or a specific update phase
    *
    * @param target - what to execute:
    *   - `TickGroup.Fixed`: runs the entire fixed update cycle. uses internal fixed timestep (default)
    *   - `TickGroup.Render`: runs the entire render update cycle. requires `delta_time`
    *   - `TickGroup.Startup`: runs the entire startup cycle. mainly for internal use or testing
    *   - `Schedule`: runs that specific schedule phase. requires `delta_time` for time-dependent phases
    * 
    * @param delta_time - optional time step in seconds. required for render loop or specific variable-time schedules
    * @param real_delta_time - 
    * 
    * @example
    * // run a single fixed tick
    * await world.tick(); 
    * 
    * // run a single render frame with 16ms dt
    * await world.tick(TickGroup.Render, 0.016);
    */
   tick(
      target?: Schedule | TickGroup,
      //
      delta_time?: number,
      real_delta_time?: number
   ): Promise<void>;

   /**
    * runs all systems registered for the given schedule
    *
    * @param schedule - the schedule enum value to run
    * @param delta_time - the time elapsed since the last update for this schedule type (in seconds). defaults to -1 if not provided
    * @param real_delta_time - 
    */
   update(
      schedule: Schedule,
      //
      delta_time?: number,
      real_delta_time?: number
   ): Promise<void>;

   /** runs the entire game loop */
   run(): Promise<void>;

   /** stops the entire game loop */
   stop(): Promise<void>;

   /**
    * cleans up the world, its systems, and plugins
    */
   cleanup(): Promise<boolean>;
}