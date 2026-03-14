'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/types/world_storage_backend.ts
 */

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';
import type { IViewInspector, InspectedNode, InspectionOptions } from '@eldritch-engine/type-utils/guerrero/inspector';
import type { Struct } from '@eldritch-engine/type-utils/guerrero/struct';

import type { IWorld } from '@self/types/world';
import type { EntityId, EntitySpawnDefinition } from '@self/types/entity';
import type { Component, ComponentConstructor, ComponentDependencies, ComponentDefinition, ComponentInitializer } from '@self/types/component';
import type { Resource, ResourceConstructor, ResourceDefinition } from '@self/types/resource';
import type { Schedule } from '@self/types/schedule';
import type { EventInput, EventReader } from '@self/types/markers';

export interface IEventWriter<T extends object> {
   send(event: EventInput<T>): void;
}

export interface IViewOptions {
   with?: ComponentConstructor[];
   with_or?: ComponentConstructor[][];
   with_optional?: ComponentConstructor[];
   without?: ComponentConstructor[];
   without_or?: ComponentConstructor[][];
   without_optional?: ComponentConstructor[];
   added?: ComponentConstructor[];
   added_or?: ComponentConstructor[][];
   added_optional?: ComponentConstructor[];
   mutated?: ComponentConstructor[];
   mutated_or?: ComponentConstructor[][];
   mutated_optional?: ComponentConstructor[];
   removed?: ComponentConstructor[];
   removed_or?: ComponentConstructor[][];
   removed_optional?: ComponentConstructor[];
}

export interface QueryRequest {
   ctor: ComponentConstructor;

   /** 
    * an ordered list of relationship component constructors to traverse to reach the target component
    *
    * empty if the component is on the local entity
    */
   relations: ComponentConstructor[];

   /** 
    * if true, the presence of the component (or its relationship anchor)
    *
    * is not required for an archetype to match this query
    */
   is_optional?: boolean;
}

export interface IWorldStorageBackend {
   resource_add_defer(definition: ResourceDefinition): void;
   resource_add_direct(definition: ResourceDefinition, options?: { skip_mutation?: boolean; }): void;
   resource_remove_defer(resource_ctor: ResourceConstructor): void;
   resource_remove_direct(resource_ctor: ResourceConstructor): boolean;

   entity_spawn_defer<T extends Component[]>(definition: EntitySpawnDefinition<T>): void;

   entity_spawn_direct<T extends Component[]>(
      definition: EntitySpawnDefinition<T>,
      parent_id?: EntityId
   ): Promise<EntityId>;

   entity_create_direct(): Promise<EntityId>;

   entity_delete_defer(
      entity: EntityId
   ): void;

   entity_delete_multiple_direct(
      entities_to_delete: EntityId[]
   ): Promise<Map<EntityId, boolean>>;

   entity_delete_direct(
      entity_id: EntityId,
      visited_during_delete?: Set<EntityId>
   ): Promise<boolean>;

   entity_find_direct(
      component_ctors: ComponentConstructor[]
   ): EntityId | undefined;

   entity_find_multiple_direct(
      component_ctors: ComponentConstructor[]
   ): Set<EntityId>;

   entity_is_alive(
      entity_id: EntityId
   ): boolean;

   entity_parent_get(
      child_id: EntityId
   ): EntityId | undefined;

   entity_children_get(
      parent_id: EntityId
   ): EntityId[];

   entity_parent_set_direct(
      child_id: EntityId,
      parent_id?: EntityId
   ): Promise<boolean>;

   entity_view(
      options?: IViewOptions
   ): IterableIterator<EntityId>;

   entity_each(
      callback: (entity_id: EntityId) => void | boolean,
      options?: IViewOptions
   ): void;

   entity_each_async(
      callback: (entity_id: EntityId) => Promise<void | boolean> | void | boolean,
      options?: IViewOptions
   ): Promise<void>;

   component_has(
      entity_id: EntityId,
      component_ctor: ComponentConstructor
   ): boolean;

   component_has_multiple(
      entity_id: EntityId,
      component_ctors: ComponentConstructor[]
   ): boolean[];

   component_get<C extends Component>(
      entity_id: EntityId,
      component_ctor: ComponentConstructor<C>
   ): C | undefined;

   component_get_multiple<CC extends Component[]>(
      entity_id: EntityId,
      component_ctors: ComponentConstructor[]
   ): {
         [K in keyof CC]: CC[K] | undefined
      };

   component_add_multiple_defer<T extends Component[]>(
      entity: EntityId,
      component_definitions: { [K in keyof T]: ComponentDefinition<T[K]> }
   ): void;

   component_add_multiple_direct<T extends Component[]>(
      entity: EntityId,
      component_definitions: { [K in keyof T]: ComponentDefinition<T[K]> }
   ): Promise<boolean>;

   component_remove_multiple_defer(
      entity: EntityId,
      component_ctors: ComponentConstructor[]
   ): void;

   component_remove_multiple_direct(
      entity: EntityId,
      component_ctors_to_remove: ComponentConstructor[],
   ): Promise<boolean>;

   component_validate_dependencies(
      final_names: Set<number>,
      dependencies?: ComponentDependencies,
      entity_id?: EntityId
   ): void;

   component_is_registered(
      ctor: ComponentConstructor
   ): boolean;

   component_construct<C extends ComponentConstructor>(
      ctor: C,
      initializer?: ComponentInitializer<InstanceType<C>>
   ): InstanceType<C>;

   component_get_all<CC extends ComponentConstructor[]>(
      entity_id: EntityId
   ): {
         [K in keyof CC]: InstanceType<CC[K]> | undefined
      };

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

   component_each<CC extends ComponentConstructor[]>(
      components: (ComponentConstructor | QueryRequest)[],
      callback: (
         entity_id: EntityId,
         ...components: { [K in keyof CC]: InstanceType<CC[K]> }
      ) => void | boolean,
      options?: IViewOptions
   ): void;

   component_each_async<CC extends ComponentConstructor[]>(
      components: (ComponentConstructor | QueryRequest)[],
      callback: (
         entity_id: EntityId,
         ...components: { [K in keyof CC]: InstanceType<CC[K]> }
      ) => Promise<void | boolean> | void | boolean,
      options?: IViewOptions
   ): Promise<void>;

   query_compile(
      components: (ComponentConstructor | QueryRequest)[],
      options?: IViewOptions
   ): void;

   state_in(state_id: number, value: number): boolean;
   state_just_entered(state_id: number, value: number): boolean;
   state_just_exited(state_id: number, value: number): boolean;
   state_set_defer(state_id: number, value: number): void;
   state_set_direct(state_id: number, value: number): void;

   event_get_writer<T extends Struct>(
      event_ctor: new (...args: any[]) => T,
      schedule: Schedule
   ): IEventWriter<T>;

   event_get_reader<T extends Struct>(
      event_ctor: new (...args: any[]) => T
   ): EventReader<T>;

   event_drain_channel_fixed<T extends Struct>(
      event_ctor: new (...args: any[]) => T
   ): Readonly<T>[];

   event_drain_channel_render<T extends Struct>(
      event_ctor: new (...args: any[]) => T
   ): Readonly<T>[];

   event_clear_all_channels(): void;

   event_get_known_types(): Iterable<new (...args: any[]) => Struct>;

   event_create_instance<T extends Struct>(
      event_ctor: new (...args: any[]) => T,
      input: EventInput<T>
   ): T;

   initialize?(world: IWorld): void;
   cleanup?(): Promise<void> | void;

   in_scheduler_initialize?(world: IWorld): Promise<void> | void;
   in_scheduler_cleanup?(world: IWorld): Promise<void> | void;

   /**
    * retrieves the underlying memory allocator instance
    */
   get_allocator?(): IAllocator | void;

   /**
    * restores the entire world state from a snapshot, completely overwriting the current state
    */
   restore?(snapshot: ArrayBufferLike): Promise<void>;

   /**
    * creates a serializable snapshot of the entire world state
    */
   snapshot?(): ArrayBufferLike;

   /// #if RUNTIME_GUERRERO_DEBUG_SCHEMA
   /**
    * **this method is only available if guerrero debug schemas are enabled during compilation & if the backend supports it**
    *
    * inspects the memory of a specific component on an entity
    */
   inspect_component<C extends Component>(
      inspector: IViewInspector,
      //
      entity_id: EntityId,
      component_ctor: ComponentConstructor<C>,
      options?: InspectionOptions
   ): InspectedNode | undefined;

   /**
    * **this method is only available if guerrero debug schemas are enabled during compilation & if the backend supports it**
    *
    * inspects the memory of a global resource
    */
   inspect_resource<R extends Resource>(
      inspector: IViewInspector,
      //
      resource_ctor: ResourceConstructor<R>,
      options?: InspectionOptions
   ): InspectedNode | undefined;

   /**
    * **this method is only available if guerrero debug schemas, and safety checks are enabled during compilation & if the backend supports it**
    *
    * walks the entire allocation registry to inspect all managed memory
    */
   inspect_all(
      inspector: IViewInspector,
      //
      options?: InspectionOptions
   ): InspectedNode[];
   /// #endif
}