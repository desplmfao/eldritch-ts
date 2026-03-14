'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/backends/ecs-storage-backend-archetype/src/operations/component.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { IAllocator, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';

import type { IWorld } from '@eldritch-engine/ecs-core/types/world';
import type { IEventWriter, IViewOptions, QueryRequest } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import type { Component, ComponentConstructor, ComponentDefinition, ComponentDependencies, ComponentInitializer } from '@eldritch-engine/ecs-core/types/component';
import { type EntityId, entity_index } from '@eldritch-engine/ecs-core/types/entity';

import { get_component_ctor, get_component_id } from '@eldritch-engine/ecs-core/registries';

import type { ResourceCommandBuffer } from '@eldritch-engine/ecs-core/ecs/resources/command_buffer';
import type { ResourceEntityAllocator } from '@eldritch-engine/ecs-core/ecs/resources/entity_allocator';
import { MOCK_BITSET, ResourceReactiveRegistry, type ReactiveBitset } from '@eldritch-engine/ecs-core/ecs/resources/reactivity';
import type { ResourceQueryCache } from '@self/ecs/resources/query_cache';
import type { ResourceHistoryPolicy, ResourceComponentHistory, ResourceGlobalVersion } from '@eldritch-engine/ecs-core/ecs/resources/history';

import type {
   ResourceEntitiesDeleted,
   ResourceComponentEntities,
   ResourceComponentLastWriteTick,
   ResourceWorldTick
} from '@eldritch-engine/ecs-core/ecs/resources/core';

import type {
   EventComponentAdded,
   EventComponentRemoved
} from '@eldritch-engine/ecs-core/ecs/events/core_events';

import { reactivity_get_or_create_bitset } from '@eldritch-engine/ecs-core/operations/reactivity';
import { history_capture } from '@eldritch-engine/ecs-core/operations/history';

import { archetype_get_target_after_change, archetype_move_entity_to } from '@self/operations/archetype';
import type { ResourceArchetypeMap } from '@self/ecs/resources/archetype';
import type { ResourceEntityTimeline } from '@self/ecs/resources/entity_timeline';

import { resolve_query_context, get_or_compile_query_function } from '@self/operations/query/resolution';
import { BatchIterator } from '@self/operations/query/iterator';
import { QueryMode, QueryTarget, ASYNC_YIELD_BATCH_SIZE } from '@self/operations/query/types';

import { MAX_ENTITIES } from '@self/constants';

/** @internal */
export const SCRATCH_ID_BUFFER: number[] = [];
/** @internal */
export const SCRATCH_ID_BUFFER_WITH: number[] = [];

/** @internal */
export const SCRATCH_COMPONENT_TUPLE = [];
/** @internal */
export const SCRATCH_COMPONENT_MAP = new Map<number, Component>();

/** @internal */
export const SCRATCH_ADD_COMPONENTS: Component[] = [];
/** @internal */
export const SCRATCH_ADD_OVERWRITTEN: Component[] = [];
/** @internal */
export const SCRATCH_ADD_ACTUALLY_ADDED: Component[] = [];
/** @internal */
export const SCRATCH_ADD_FINAL_VALUES = new Map<number, Component>();
/** @internal */
export const SCRATCH_ADD_VALIDATION_IDS = new Set<number>();
/** @internal */
export const SCRATCH_ADD_TEMP_VALIDATION_IDS = new Set<number>();
/** @internal */
export const SCRATCH_ADD_TYPE_IDS: number[] = [];
/** @internal */
export const SCRATCH_ADD_FINAL_IDS = new Set<number>();

/** @internal */
export const SCRATCH_REMOVE_SET = new Set<number>();
/** @internal */
export const SCRATCH_REMOVE_ACTUALLY_REMOVED: Component[] = [];
/** @internal */
export const SCRATCH_REMOVE_FINAL_IDS = new Set<number>();
/** @internal */
export const SCRATCH_REMOVE_VALIDATION_IDS = new Set<number>();
/** @internal */
export const SCRATCH_REMOVE_TYPE_IDS: number[] = [];

/** @internal */
export const SCRATCH_TEMPORARY_COPIES: Component[] = [];

/** @internal */
export const SCRATCH_SAFETY_TYPE_NAMES = new Set<string>();

export function component_add_multiple_defer(
   r_command_buffer: ResourceCommandBuffer,
   //
   entity: EntityId,
   component_definitions_to_add: ComponentDefinition[]
): void {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   /// #if IS_SAFETY_ENABLED
   SCRATCH_SAFETY_TYPE_NAMES.clear();

   for (const [ctor] of component_definitions_to_add) {
      if (SCRATCH_SAFETY_TYPE_NAMES.has(ctor.name)) {
         const message = `entity '${entity}': cannot defer add of multiple components of the same type ('${ctor.name}') in a single call`;

         logger.critical(message);
         throw new Error(message);
      }

      SCRATCH_SAFETY_TYPE_NAMES.add(ctor.name);
   }
   /// #endif

   const buffer = r_command_buffer.get_current_buffer();

   if (buffer.delete_entity_commands.has(entity)) {
      return;
   }

   let entity_adds = buffer.component_adds.get(entity);

   if (!entity_adds) {
      entity_adds = [];

      buffer.component_adds.set(entity, entity_adds);
   }

   const entity_removes = buffer.component_removes.get(entity);

   for (const definition of component_definitions_to_add) {
      const id = get_component_id(definition[0]);

      if (entity_removes) {
         const idx = entity_removes.indexOf(id);

         if (idx !== -1) {
            entity_removes.splice(idx, 1);
         }
      }

      const prev_add_idx = entity_adds.findIndex((def) => get_component_id(def[0]) === id);

      if (prev_add_idx !== -1) {
         entity_adds[prev_add_idx] = definition;
      } else {
         entity_adds.push(definition);
      }
   }
}

export function component_remove_multiple_defer(
   r_command_buffer: ResourceCommandBuffer,
   //
   entity: EntityId,
   component_ctors: ComponentConstructor[]
): void {
   const buffer = r_command_buffer.get_current_buffer();

   if (buffer.delete_entity_commands.has(entity)) {
      return;
   }

   let entity_removes = buffer.component_removes.get(entity);

   if (!entity_removes) {
      entity_removes = [];
      buffer.component_removes.set(entity, entity_removes);
   }

   const entity_adds = buffer.component_adds.get(entity);

   for (const ctor of component_ctors) {
      const id = get_component_id(ctor);

      if (entity_adds) {
         const idx = entity_adds.findIndex((def) => get_component_id(def[0]) === id);

         if (idx !== -1) {
            entity_adds.splice(idx, 1);
         }
      }

      if (!entity_removes.includes(id)) {
         entity_removes.push(id);
      }
   }
}

export function component_has(
   r_archetypes: ResourceArchetypeMap,
   r_entity_timeline: ResourceEntityTimeline,
   //
   entity_id: EntityId,
   component_ctor: ComponentConstructor
): boolean {
   const loc = r_entity_timeline.get_current_location(entity_id);

   if (!loc) {
      return false;
   }

   const arch = r_archetypes.archetypes_by_internal_id.get(loc.archetype_id);

   if (!arch) {
      return false;
   }

   const id = get_component_id(component_ctor);

   return arch.component_ids.includes(id);
}

export function component_has_multiple(
   r_archetypes: ResourceArchetypeMap,
   r_entity_timeline: ResourceEntityTimeline,
   //
   entity_id: EntityId,
   component_ctors: ComponentConstructor[]
): boolean[] {
   const loc = r_entity_timeline.get_current_location(entity_id);

   const results = new Array(component_ctors.length).fill(false);

   if (!loc) {
      return results;
   }

   const arch = r_archetypes.archetypes_by_internal_id.get(loc.archetype_id);

   if (!arch) {
      return results;
   }

   for (let i = 0; i < component_ctors.length; i++) {
      const id = get_component_id(component_ctors[i]!);

      results[i] = arch.component_ids.includes(id);
   }

   return results;
}

export function component_get<C extends ComponentConstructor>(
   allocator: IAllocator,
   //
   r_archetypes: ResourceArchetypeMap,
   r_entity_timeline: ResourceEntityTimeline,
   //
   entity_id: EntityId,
   component_ctor: C
): InstanceType<C> | undefined {
   const loc = r_entity_timeline.get_current_location(entity_id);

   if (!loc) {
      return;
   }

   const archetype = r_archetypes.archetypes_by_internal_id.get(loc.archetype_id)!;
   const id = get_component_id(component_ctor);

   const col_idx = archetype.component_ids.indexOf(id);

   if (col_idx === -1) {
      return;
   }

   const page = archetype.pages.get(loc.page_index);

   if (!page) {
      return;
   }

   const size = archetype.component_sizes.get(col_idx)!;
   const ptr = page.data_pointers.get(col_idx)! + (loc.row * size);

   return new component_ctor(allocator.buffer, ptr, allocator) as InstanceType<C>;
}

export function component_get_multiple<CC extends ComponentConstructor[]>(
   allocator: IAllocator,
   //
   r_archetypes: ResourceArchetypeMap,
   r_entity_timeline: ResourceEntityTimeline,
   //
   entity_id: EntityId,
   component_ctors: ComponentConstructor[]
): {
      [K in keyof CC]: InstanceType<CC[K]> | undefined
   } {
   const loc = r_entity_timeline.get_current_location(entity_id);

   const results = [] as {
      [K in keyof CC]: InstanceType<CC[K]> | undefined;
   };

   if (!loc) {
      for (let i = 0; i < component_ctors.length; i++) {
         results.push(undefined);
      }

      return results;
   }

   const archetype = r_archetypes.archetypes_by_internal_id.get(loc.archetype_id)!;
   const page = archetype.pages.get(loc.page_index);

   for (const ctor of component_ctors) {
      const id = get_component_id(ctor);

      const col_idx = archetype.component_ids.indexOf(id);

      if (
         col_idx === -1
         || !page
      ) {
         results.push(undefined);

         continue;
      }

      const size = archetype.component_sizes.get(col_idx)!;
      const ptr = page.data_pointers.get(col_idx)! + (loc.row * size);

      results.push(new ctor(allocator.buffer, ptr, allocator));
   }

   return results;
}

export async function component_add_multiple_direct<T extends Component[]>(
   world: IWorld,
   //
   allocator: IAllocator,
   //
   r_archetypes: ResourceArchetypeMap,
   r_entity_timeline: ResourceEntityTimeline,
   r_reactivity: ResourceReactiveRegistry,
   r_deleted_entities: ResourceEntitiesDeleted,
   r_component_entities: ResourceComponentEntities,
   r_component_last_write_tick: ResourceComponentLastWriteTick,
   r_world_tick: ResourceWorldTick,
   r_history_policy: ResourceHistoryPolicy,
   r_component_history: ResourceComponentHistory,
   r_global_version: ResourceGlobalVersion,
   //
   writer_component_added: IEventWriter<EventComponentAdded>,
   writer_component_removed: IEventWriter<EventComponentRemoved>,
   //
   entity: EntityId,
   component_definitions_to_add: ComponentDefinition[]
): Promise<boolean> {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   SCRATCH_ADD_COMPONENTS.length = 0;
   SCRATCH_ADD_OVERWRITTEN.length = 0;
   SCRATCH_ADD_ACTUALLY_ADDED.length = 0;
   SCRATCH_ADD_FINAL_VALUES.clear();
   SCRATCH_ADD_VALIDATION_IDS.clear();
   SCRATCH_ADD_TEMP_VALIDATION_IDS.clear();
   SCRATCH_ADD_TYPE_IDS.length = 0;
   SCRATCH_ADD_FINAL_IDS.clear();
   SCRATCH_TEMPORARY_COPIES.length = 0;

   const entity_idx = entity_index(entity);

   for (const [ctor, initializer_or_value] of component_definitions_to_add) {
      const id = get_component_id(ctor);

      /// #if IS_SAFETY_ENABLED
      if (id === -1) {
         const message = `component '${ctor.name}' is not registered in the ALL_COMPONENTS registry`;

         logger.critical(message);
         throw new Error(message);
      }
      /// #endif

      const mutated_bitset = reactivity_get_or_create_bitset(r_reactivity, id, 'mutated', MAX_ENTITIES);

      let instance: Component;

      instance = allocator.create(
         ctor,
         //
         mutated_bitset,
         entity_idx
      );

      if (initializer_or_value) {
         Object.assign(instance, initializer_or_value);
      }

      SCRATCH_ADD_COMPONENTS.push(instance);
   }

   const loc = r_entity_timeline.get_current_location(entity_idx);

   if (!loc) {
      const message = `entity '${entity}': archetype map missing for direct add`;

      logger.critical(message);
      throw new Error(message);
   }

   /// #if IS_SAFETY_ENABLED
   SCRATCH_SAFETY_TYPE_NAMES.clear();

   for (const component of SCRATCH_ADD_COMPONENTS) {
      const name = component.constructor.name;

      if (SCRATCH_SAFETY_TYPE_NAMES.has(name)) {
         const message = `entity '${entity}': cannot add multiple components of the same type ('${name}') in a single call`;

         logger.critical(message);
         throw new Error(message);
      }

      SCRATCH_SAFETY_TYPE_NAMES.add(name);
   }

   if (r_deleted_entities.data.has(entity_idx)) {
      const message = `entity '${entity}': failed direct component add, entity is deleted`;

      logger.critical(message);
      throw new Error(message);
   }
   /// #endif

   const current_archetype = r_archetypes.archetypes_by_internal_id.get(loc.archetype_id)!;

   for (const id of current_archetype.component_ids) {
      SCRATCH_ADD_VALIDATION_IDS.add(id);
      SCRATCH_ADD_FINAL_IDS.add(id);
   }

   let changed = false;

   for (const component of SCRATCH_ADD_COMPONENTS) {
      const ctor = component.constructor as ComponentConstructor;
      const id = get_component_id(ctor);

      SCRATCH_ADD_TEMP_VALIDATION_IDS.clear();

      for (const n of SCRATCH_ADD_VALIDATION_IDS) {
         SCRATCH_ADD_TEMP_VALIDATION_IDS.add(n);
      }

      SCRATCH_ADD_TEMP_VALIDATION_IDS.add(id);

      try {
         world.storage_backend.component_validate_dependencies(SCRATCH_ADD_TEMP_VALIDATION_IDS, component.dependencies, entity);
      } catch (e: any) {
         const message = `entity '${entity}': validation failed adding component '${ctor.name}'. required dependency check failed\n${e.message}`;

         logger.critical(message);
         throw new Error(message, { cause: e });
      }

      const existing_transient = current_archetype.component_ids.includes(id)
         ? component_get(allocator, r_archetypes, r_entity_timeline, entity, ctor)
         : undefined;

      if (existing_transient) {
         const standalone = allocator.create(ctor);

         standalone.z_$copy_from(existing_transient);

         history_capture(
            world,
            //
            r_history_policy,
            r_component_history,
            r_global_version,
            //
            entity,
            standalone,
            r_world_tick.data
         );

         SCRATCH_ADD_OVERWRITTEN.push(standalone);
         SCRATCH_ADD_FINAL_VALUES.set(id, component);

         changed = true;
      } else {
         SCRATCH_ADD_FINAL_IDS.add(id);
         SCRATCH_ADD_FINAL_VALUES.set(id, component);
         SCRATCH_ADD_TYPE_IDS.push(id);

         changed = true;
      }

      SCRATCH_ADD_ACTUALLY_ADDED.push(component);
      SCRATCH_ADD_VALIDATION_IDS.add(id);

      if (!r_component_entities.data.has(id)) {
         r_component_entities.data.emplace(id);
      }

      r_component_entities.data.get(id)?.add(entity_idx);
   }

   if (changed) {
      for (const added_comp of SCRATCH_ADD_ACTUALLY_ADDED) {
         const id = get_component_id(added_comp.constructor as ComponentConstructor);
         const is_new = !current_archetype.component_ids.includes(id);

         if (is_new) {
            const bitset = reactivity_get_or_create_bitset(r_reactivity, id, 'added', MAX_ENTITIES);

            bitset.set(entity_idx);
         } else {
            const mutated_bitset = reactivity_get_or_create_bitset(r_reactivity, id, 'mutated', MAX_ENTITIES);

            mutated_bitset.set(entity_idx);
         }
      }

      for (const overwritten_comp of SCRATCH_ADD_OVERWRITTEN) {
         writer_component_removed.send({
            entity_id: entity,
            component: overwritten_comp,
            is_overwrite: true
         });
      }

      const target_archetype = archetype_get_target_after_change(
         allocator,
         //
         r_archetypes,
         current_archetype,
         //
         SCRATCH_ADD_TYPE_IDS,
         undefined
      );

      if (target_archetype.internal_id !== current_archetype.internal_id) {
         SCRATCH_COMPONENT_MAP.clear();

         for (const id of SCRATCH_ADD_FINAL_IDS) {
            const ctor = get_component_ctor(id)!;
            let comp_to_use = SCRATCH_ADD_FINAL_VALUES.get(id);

            if (!comp_to_use) {
               const transient = component_get(allocator, r_archetypes, r_entity_timeline, entity, ctor);

               if (transient) {
                  const standalone = allocator.create(ctor);
                  standalone.z_$copy_from(transient);

                  comp_to_use = standalone;

                  SCRATCH_TEMPORARY_COPIES.push(standalone);
               } else {
                  const message = `entity '${entity}': inconsistency! expected component id '${id}' to exist for archetype move construction`;

                  logger.critical(message);
                  throw new Error(message);
               }
            }

            SCRATCH_COMPONENT_MAP.set(id, comp_to_use);
         }

         archetype_move_entity_to(
            allocator,
            //
            r_archetypes,
            r_entity_timeline,
            //
            entity,
            target_archetype.id,
            SCRATCH_COMPONENT_MAP,
            r_world_tick.data
         );

         logger.trace(`entity '${entity}': archetype updated to ${target_archetype.id}`);

         for (const temp of SCRATCH_TEMPORARY_COPIES) {
            temp.free?.();

            allocator.destroy(temp);
         }

         SCRATCH_TEMPORARY_COPIES.length = 0;
      } else {
         const page = current_archetype.pages.get(loc.page_index)!;
         const row = loc.row;

         for (const component_to_add of SCRATCH_ADD_COMPONENTS) {
            const id = get_component_id(component_to_add.constructor as ComponentConstructor);
            const col_idx = current_archetype.component_ids.indexOf(id);

            if (col_idx !== -1) {
               const size = current_archetype.component_sizes.get(col_idx)!;
               const ptr = page.data_pointers.get(col_idx)! + (row * size);
               const view = new (component_to_add.constructor as ComponentConstructor)(allocator.buffer, ptr, allocator);

               view.z_$copy_from(component_to_add);

               current_archetype.last_write_tick.set(id, r_world_tick.data);

               logger.trace(`entity '${entity}': overwrote component instance for id '${id}' in-place in archetype ${current_archetype.id}`);
            }
         }
      }

      for (const added_comp of SCRATCH_ADD_ACTUALLY_ADDED) {
         const name = added_comp.constructor.name;

         writer_component_added.send({
            entity_id: entity,
            component: added_comp,
            overwritten_component: SCRATCH_ADD_OVERWRITTEN.find((c) => c.constructor.name === name)
         });
      }

      const new_loc = r_entity_timeline.get_current_location(entity_idx)!;
      const final_archetype = r_archetypes.archetypes_by_internal_id.get(new_loc.archetype_id);

      if (final_archetype) {
         for (const comp_id_in_final_archetype of final_archetype.component_ids) {
            r_component_last_write_tick.data.set(comp_id_in_final_archetype, r_world_tick.data);
            final_archetype.last_write_tick.set(comp_id_in_final_archetype, r_world_tick.data);
         }
      }
   } else {
      for (const comp of SCRATCH_ADD_COMPONENTS) {
         comp.free?.();

         allocator.destroy(comp);
      }
   }

   return changed;
}

export async function component_remove_multiple_direct(
   world: IWorld,
   //
   allocator: IAllocator,
   //
   r_archetypes: ResourceArchetypeMap,
   r_entity_timeline: ResourceEntityTimeline,
   r_reactivity: ResourceReactiveRegistry,
   r_deleted_entities: ResourceEntitiesDeleted,
   r_component_entities: ResourceComponentEntities,
   r_component_last_write_tick: ResourceComponentLastWriteTick,
   r_world_tick: ResourceWorldTick,
   r_history_policy: ResourceHistoryPolicy,
   r_component_history: ResourceComponentHistory,
   r_global_version: ResourceGlobalVersion,
   //
   writer_component_removed: IEventWriter<EventComponentRemoved>,
   //
   entity: EntityId,
   component_ctors_to_remove: ComponentConstructor[],
): Promise<boolean> {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   SCRATCH_REMOVE_SET.clear();
   SCRATCH_REMOVE_ACTUALLY_REMOVED.length = 0;
   SCRATCH_REMOVE_FINAL_IDS.clear();
   SCRATCH_REMOVE_VALIDATION_IDS.clear();
   SCRATCH_REMOVE_TYPE_IDS.length = 0;
   SCRATCH_TEMPORARY_COPIES.length = 0;

   const entity_idx = entity_index(entity);

   if (r_deleted_entities.data.has(entity_idx)) {
      logger.warn(`entity '${entity}': attempted direct component remove, but entity is deleted. skipping`);

      return false;
   }

   if (component_ctors_to_remove.length === 0) {
      return false;
   }

   const loc = r_entity_timeline.get_current_location(entity_idx);

   if (!loc) {
      const message = `entity '${entity}': archetype map missing for direct remove`;

      logger.critical(message);
      throw new Error(message);
   }

   const current_archetype = r_archetypes.archetypes_by_internal_id.get(loc.archetype_id)!;

   for (const ctor of component_ctors_to_remove) {
      SCRATCH_REMOVE_SET.add(get_component_id(ctor));
   }

   for (const ctor_to_check_removal of component_ctors_to_remove) {
      const id_to_remove = get_component_id(ctor_to_check_removal);

      if (!current_archetype.component_ids.includes(id_to_remove)) {
         continue;
      }

      for (const remaining_id of current_archetype.component_ids) {
         if (
            remaining_id === id_to_remove
            || SCRATCH_REMOVE_SET.has(remaining_id)
         ) {
            continue;
         }

         /// #if IS_SAFETY_ENABLED
         const remaining_ctor = get_component_ctor(remaining_id)!;
         const remaining_transient = component_get(allocator, r_archetypes, r_entity_timeline, entity, remaining_ctor);

         if (!remaining_transient) {
            const message = `missing component '${remaining_id}'`;

            logger.critical(message);
            throw new Error(message);
         }

         const dependencies = remaining_transient.dependencies?.components;

         if (dependencies) {
            for (const required_ctor of dependencies) {
               const required_id = get_component_id(required_ctor);

               if (required_id === id_to_remove) {
                  const message = `entity '${entity}': cannot remove component '${ctor_to_check_removal.name}'. component '${remaining_ctor.name}' depends on it and is not being removed simultaneously`;

                  logger.critical(message);
                  throw new Error(message);
               }
            }
         }
         /// #endif
      }
   }

   for (const id of current_archetype.component_ids) {
      SCRATCH_REMOVE_FINAL_IDS.add(id);
   }

   let changed = false;

   for (const ctor of component_ctors_to_remove) {
      const id = get_component_id(ctor);

      if (SCRATCH_REMOVE_FINAL_IDS.has(id)) {
         const transient = component_get(allocator, r_archetypes, r_entity_timeline, entity, ctor);

         if (transient) {
            const standalone_removed = allocator.create(ctor);

            standalone_removed.z_$copy_from(transient);

            history_capture(
               world,
               //
               r_history_policy,
               r_component_history,
               r_global_version,
               //
               entity,
               standalone_removed,
               r_world_tick.data
            );

            SCRATCH_REMOVE_ACTUALLY_REMOVED.push(standalone_removed);
         }

         /// #if IS_SAFETY_ENABLED
         else {
            const message = `entity '${entity}': expected component ${ctor.name} not found via component_get during removal finalization, despite archetype indicating presence`;

            logger.critical(message);
            throw new Error(message);
         }
         /// #endif

         SCRATCH_REMOVE_FINAL_IDS.delete(id);
         SCRATCH_REMOVE_TYPE_IDS.push(id);

         changed = true;

         if (id !== -1) {
            const bitset = reactivity_get_or_create_bitset(r_reactivity, id, 'removed', MAX_ENTITIES);

            bitset.set(entity_idx);
         }

         const sparse_set = r_component_entities.data.get(id);

         if (sparse_set) {
            sparse_set.delete(entity_idx);

            if (sparse_set.size === 0) {
               r_component_entities.data.delete(id);
            }
         }
      }
   }

   if (changed) {
      SCRATCH_COMPONENT_MAP.clear();

      for (const id of SCRATCH_REMOVE_FINAL_IDS) {
         const ctor = get_component_ctor(id)!;
         const transient = component_get(allocator, r_archetypes, r_entity_timeline, entity, ctor);

         if (transient) {
            const temp_standalone = allocator.create(ctor);

            temp_standalone.z_$copy_from(transient);

            SCRATCH_COMPONENT_MAP.set(id, temp_standalone);
            SCRATCH_TEMPORARY_COPIES.push(temp_standalone);
         }

         /// #if IS_SAFETY_ENABLED
         else {
            const target_archetype = archetype_get_target_after_change(
               allocator,
               //
               r_archetypes,
               current_archetype,
               //
               undefined,
               SCRATCH_REMOVE_TYPE_IDS
            );

            const message = `entity '${entity}': inconsistency! expected component id '${id}' to exist for archetype move construction after removal, but it was missing. target archetype: ${target_archetype.id}`;

            logger.critical(message);
            throw new Error(message);
         }
         /// #endif
      }

      const target_archetype = archetype_get_target_after_change(
         allocator,
         //
         r_archetypes,
         current_archetype,
         //
         undefined,
         SCRATCH_REMOVE_TYPE_IDS
      );

      let moved = false;

      if (target_archetype.internal_id !== current_archetype.internal_id) {
         archetype_move_entity_to(
            allocator,
            //
            r_archetypes,
            r_entity_timeline,
            //
            entity,
            target_archetype.id,
            SCRATCH_COMPONENT_MAP,
            r_world_tick.data
         );

         moved = true;

         logger.trace(`entity '${entity}': archetype updated to ${target_archetype.id}`);
      }

      for (const temp of SCRATCH_TEMPORARY_COPIES) {
         temp.free?.();

         allocator.destroy(temp);
      }

      SCRATCH_TEMPORARY_COPIES.length = 0;

      for (const removed_instance of SCRATCH_REMOVE_ACTUALLY_REMOVED) {
         writer_component_removed.send({
            entity_id: entity,
            component: removed_instance,
            is_overwrite: false
         });
      }

      if (moved) {
         for (const comp_id_in_final_archetype of target_archetype.component_ids) {
            r_component_last_write_tick.data.set(comp_id_in_final_archetype, r_world_tick.data);
            target_archetype.last_write_tick.set(comp_id_in_final_archetype, r_world_tick.data);
         }

         for (const removed_comp_ctor of component_ctors_to_remove) {
            const id = get_component_id(removed_comp_ctor);

            r_component_last_write_tick.data.set(id, r_world_tick.data);
         }
      } else {
         for (const removed_comp_ctor of component_ctors_to_remove) {
            const id = get_component_id(removed_comp_ctor);

            r_component_last_write_tick.data.set(id, r_world_tick.data);
         }
      }
   }

   return changed;
}

export function component_validate_dependencies(
   final_ids: Set<number>,
   dependencies?: ComponentDependencies,
   entity_id?: EntityId
): void {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   const entity_context = entity_id != null
      ? ` for entity '${entity_id}'`
      : '';

   if (dependencies?.components) {
      for (const required_ctor of dependencies.components) {
         const id = get_component_id(required_ctor);

         if (!final_ids.has(id)) {
            const message = `entity '${entity_id}': component dependency error: required component '${required_ctor.name}' (id ${id}) is missing${entity_context}`;

            logger.critical(message);
            throw new Error(message);
         }

         logger.trace(`entity '${entity_id}': dependency satisfied: '${required_ctor.name}'`);
      }
   }
}

export function component_is_registered(
   r_component_entities: ResourceComponentEntities,
   //
   ctor: ComponentConstructor
): boolean {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   const id = get_component_id(ctor);
   const sparse_set = r_component_entities.data.get(id);

   const is_registered = !!sparse_set
      && sparse_set.size > 0;

   logger.trace(`component ${ctor.name} (id ${id}): ${is_registered ? `registered` : 'not registered'}`);

   return is_registered;
}

export function component_construct<C extends ComponentConstructor>(
   allocator: IAllocator,
   //
   ctor: C,
   initializer: ComponentInitializer<InstanceType<C>> | undefined,
   //
   bitset?: ReactiveBitset,
   bitset_entity_index?: number
): InstanceType<C> {
   let instance: InstanceType<C>;

   // @ts-expect-error - casting static schema
   const schema = ctor.z_$schema as SchemaLayout;
   //@ts-expect-error
   const ptr = allocator.allocate(schema.total_size, ctor);

   instance = new ctor(
      allocator.buffer,
      ptr,
      allocator,
      //
      undefined,
      undefined,
      //
      true,
      //
      bitset ? bitset : MOCK_BITSET,
      bitset_entity_index ? bitset_entity_index : -1
   ) as InstanceType<C>;

   if (initializer) {
      Object.assign(instance, initializer as object);
   }

   return instance as InstanceType<C>;
}

export function component_get_all<CC extends ComponentConstructor[]>(
   allocator: IAllocator,
   r_archetypes: ResourceArchetypeMap,
   r_entity_timeline: ResourceEntityTimeline,
   //
   entity_id: EntityId
): {
      [K in keyof CC]: InstanceType<CC[K]> | undefined
   } {
   const idx = entity_index(entity_id);
   const loc = r_entity_timeline.get_current_location(idx);

   const components = [] as {
      [K in keyof CC]: InstanceType<CC[K]> | undefined
   };

   if (!loc) {
      return components;
   }

   const archetype = r_archetypes.archetypes_by_internal_id.get(loc.archetype_id)!;
   const page = archetype.pages.get(loc.page_index);

   if (!page) {
      return components;
   }

   for (let i = 0; i < archetype.component_ids.length; i++) {
      const id = archetype.component_ids.get(i)!;
      const ctor = get_component_ctor(id);

      if (!ctor) {
         continue;
      }

      const size = archetype.component_sizes.get(i)!;
      const ptr = page.data_pointers.get(i)! + (loc.row * size);

      components.push(new ctor(allocator.buffer, ptr, allocator) as InstanceType<any>);
   }

   return components;
}

export function component_each<CC extends ComponentConstructor[]>(
   allocator: IAllocator,
   //
   r_archetypes: ResourceArchetypeMap,
   r_entity_timeline: ResourceEntityTimeline,
   r_query_cache: ResourceQueryCache,
   r_reactivity: ResourceReactiveRegistry,
   r_entity_allocator: ResourceEntityAllocator,
   //
   components: (ComponentConstructor | QueryRequest)[],
   callback: (
      entity_id: EntityId,
      ...components: { [K in keyof CC]: InstanceType<CC[K]> }
   ) => void | boolean,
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
      components,
      options
   );

   if (context.is_empty) {
      return;
   }

   const fn = get_or_compile_query_function(context.cache_key, components, context.is_reactive, QueryMode.Direct, QueryTarget.Component, false);

   fn(context.execution_args, undefined, undefined, undefined, 0, callback, 0);
}

export async function component_each_async<CC extends ComponentConstructor[]>(
   allocator: IAllocator,
   //
   r_archetypes: ResourceArchetypeMap,
   r_entity_timeline: ResourceEntityTimeline,
   r_query_cache: ResourceQueryCache,
   r_reactivity: ResourceReactiveRegistry,
   r_entity_allocator: ResourceEntityAllocator,
   //
   components: (ComponentConstructor | QueryRequest)[],
   callback: (
      entity_id: EntityId,
      ...components: { [K in keyof CC]: InstanceType<CC[K]> }
   ) => Promise<void | boolean> | void | boolean,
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
      components,
      options
   );

   if (context.is_empty) {
      return;
   }

   const fn = get_or_compile_query_function(context.cache_key, components, context.is_reactive, QueryMode.Direct, QueryTarget.Component, true);

   await fn(context.execution_args, undefined, undefined, undefined, 0, callback, ASYNC_YIELD_BATCH_SIZE);
}

export function component_view<CC extends ComponentConstructor[]>(
   allocator: IAllocator,
   //
   r_archetypes: ResourceArchetypeMap,
   r_entity_timeline: ResourceEntityTimeline,
   r_query_cache: ResourceQueryCache,
   r_reactivity: ResourceReactiveRegistry,
   r_entity_allocator: ResourceEntityAllocator,
   //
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
   using context = resolve_query_context(
      allocator,
      //
      r_archetypes,
      r_entity_timeline,
      r_query_cache,
      r_reactivity,
      r_entity_allocator,
      //
      components,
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
      } as IterableIterator<
         [
            EntityId,
            {
               [K in keyof CC]: InstanceType<CC[K]>;
            }
         ]
      >;
   }

   const fn = get_or_compile_query_function(context.cache_key, components, context.is_reactive, QueryMode.Batch, QueryTarget.Component, false);

   return new BatchIterator(fn, context.execution_args, components.length, true);
}