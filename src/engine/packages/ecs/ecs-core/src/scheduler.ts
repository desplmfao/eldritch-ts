'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/scheduler.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { IWorld } from '@self/types/world';
import type { Plugin } from '@self/types/plugin';
import type { SystemEntry, System, SystemDependencies } from '@self/types/system';
import type { SystemSetConstructor, SystemSetConfig } from '@self/types/system_set';
import { Schedule, SCHEDULE_TO_NAME } from '@self/types/schedule';

import { ResourceCheckDependsComponent, ResourceCurrentSchedule } from '@self/ecs/resources/core';

import {
   EventSystemCleaned,
   EventSystemCreated,
   EventSystemInitialized,
   EventSystemStopped
} from '@self/ecs/events/core_events';

import { get_component_id } from '@self/registries';

/** @internal */
export const SCRATCH_SCHEDULE_LIST: Schedule[] = [];
/** @internal */
export const SCRATCH_SORT_ENTRIES: SystemEntry[] = [];
/** @internal */
export const SCRATCH_ADDED_NAMES: string[] = [];
/** @internal */
export const SCRATCH_REMOVED_NAMES: string[] = [];

export class Scheduler {
   z_$world: IWorld;
   z_$owner_plugin: Plugin;

   z_$resource_check_dependencies_component: ResourceCheckDependsComponent;

   pending_additions: Map<
      System,
      {
         schedules: Schedule[];
         order: number;
      }
   > = new Map();

   pending_removals: Set<System> = new Set();
   systems_by_schedule: Map<Schedule, Set<SystemEntry>> = new Map();

   initialized_systems: Set<System> = new Set();
   cleaned_up_systems: Set<System> = new Set();

   constructor(
      world: IWorld,
      owner_plugin: Plugin
   ) {
      this.z_$world = world;
      this.z_$owner_plugin = owner_plugin;

      this.z_$resource_check_dependencies_component = this.z_$world.storage.get(ResourceCheckDependsComponent)!;
   }

   /**
    * configures the ordering constraints for a system set
    * 
    * @param set the class constructor of the system set to configure
    * @param config the configuration object defining 'before' and 'after' constraints
    */
   configure_set(
      set: SystemSetConstructor,
      config: SystemSetConfig
   ): void {
      this.z_$world.master_scheduler.configure_set(set, config);
   }

   /** gets an active or pending system instance by its class type */
   system_get<S extends System>(
      system_type: new (...args: unknown[]) => S
   ): S {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      logger.trace(`searching for system type: ${system_type.name}`);

      for (const schedule_systems of this.systems_by_schedule.values()) {
         for (const { system } of schedule_systems) {
            if (system instanceof system_type) {
               return system;
            }
         }
      }

      for (const system of this.pending_additions.keys()) {
         if (system instanceof system_type) {
            logger.trace(`found system type ${system_type.name} in pending additions`);

            return system;
         }
      }

      /// #if IS_SAFETY_ENABLED
      {
         const message = `system of type '${system_type.name}' not found in scheduler`;

         logger.critical(message);
         throw new Error(message);
      }
      /// #endif
   }

   /** gets all currently active system entries grouped by schedule */
   get_active_systems_by_schedule(): Map<Schedule, Set<SystemEntry>> {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      logger.trace('retrieving active systems');

      this.process_pending_systems_internal();

      return this.systems_by_schedule;
   }

   get_active_systems_for_schedule_phase(
      schedule: Schedule
   ): SystemEntry[] {
      this.process_pending_systems_internal();

      const entries = this.systems_by_schedule.get(schedule);

      return entries ? [...entries] : [];
   }

   async system_add_multiple(
      systems: [
         schedules: Schedule | Schedule[],
         system: System
      ][]
   ): Promise<void> {
      for await (const [schedules, system] of systems) {
         await this.system_add(schedules, system);
      }
   }

   /**
    * schedules a system to be added during the next processing phase
    *
    * @throws if the system is missing required properties or dependencies are not met
    */
   async system_add(
      schedules: Schedule | Schedule[],
      system: System,
   ): Promise<boolean> {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      const name = system.constructor.name;

      SCRATCH_SCHEDULE_LIST.length = 0;

      if (Array.isArray(schedules)) {
         for (let i = 0; i < schedules.length; i++) {
            SCRATCH_SCHEDULE_LIST.push(schedules[i]!);
         }
      } else {
         SCRATCH_SCHEDULE_LIST.push(schedules);
      }

      /// #if LOGGER_HAS_TRACE
      const schedule_names = SCRATCH_SCHEDULE_LIST
         .map((s) => SCHEDULE_TO_NAME[s])
         .join(', ');

      logger.trace(`scheduling system '${name}' for addition to schedules: [${schedule_names}]`);
      /// #endif

      /// #if IS_SAFETY_ENABLED
      if (!system.dependencies) {
         {
            const message = `cannot add system '${name}': missing required 'dependencies' property`;

            logger.critical(message);
            throw new Error(message);
         }
      } else if (!(SCRATCH_SCHEDULE_LIST.length > 0)) {
         {
            const message = `cannot add system '${name}': no target schedules provided`;

            logger.critical(message);
            throw new Error(message);
         }
      }
      /// #endif

      logger.trace(`validating dependencies for system '${name}'`);

      this.validate_dependencies(name, system.dependencies);

      const final_schedules = [...SCRATCH_SCHEDULE_LIST];

      if (this.pending_additions.has(system)) {
         const existing = this.pending_additions.get(system)!;

         for (const s of final_schedules) {
            if (!existing.schedules.includes(s)) {
               existing.schedules.push(s);
            }
         }
      } else {
         this.pending_additions.set(
            system,
            {
               schedules: final_schedules,
               order: system.order ?? 0
            }
         );
      }

      if (this.pending_removals.has(system)) {
         this.pending_removals.delete(system);
      }

      this.z_$world.master_scheduler.register_system(this.z_$owner_plugin, system, final_schedules);

      const current_schedule = this.z_$world.storage.get(ResourceCurrentSchedule)?.data ?? Schedule.FixedUpdateFlush;
      const event_writer = this.z_$world.storage_backend.event_get_writer(EventSystemCreated, current_schedule);

      event_writer.send({
         system_name: system.constructor.name
      });

      return true;
   }

   /** schedules a system for removal during the next processing phase */
   async system_remove(
      system: System
   ) {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      const current_schedule = this.z_$world.storage.get(ResourceCurrentSchedule)?.data ?? Schedule.FixedUpdateFlush;
      const event_writer = this.z_$world.storage_backend.event_get_writer(EventSystemStopped, current_schedule);

      if (this.pending_additions.has(system)) {
         this.pending_additions.delete(system);
         this.z_$world.master_scheduler.unregister_system(this.z_$owner_plugin, system);

         event_writer.send({
            system_name: system.constructor.name
         });

         return;
      }

      let exists_in_this_plugin = false;

      for (const schedule_set of this.systems_by_schedule.values()) {
         for (const entry of schedule_set) {
            if (entry.system === system) {
               exists_in_this_plugin = true;

               break;
            }
         }

         if (exists_in_this_plugin) {
            break;
         }
      }

      /// #if IS_SAFETY_ENABLED
      if (
         !exists_in_this_plugin
         && !this.pending_removals.has(system)
      ) {
         logger.warn(`attempted to remove system '${system.constructor.name}' from plugin '${this.z_$owner_plugin.constructor.name}', but it was not found as a pending or active system`);
      }
      /// #endif

      if (
         exists_in_this_plugin
         && !this.pending_removals.has(system)
      ) {
         this.pending_removals.add(system);

         this.z_$world.master_scheduler.unregister_system(this.z_$owner_plugin, system);

         event_writer.send({
            system_name: system.constructor.name
         });
      }
   }

   get_all_unique_systems(): Set<System> {
      const unique_systems = new Set<System>();

      for (const schedule_systems of this.systems_by_schedule.values()) {
         for (const { system } of schedule_systems) {
            unique_systems.add(system);
         }
      }

      for (const system of this.pending_additions.keys()) {
         unique_systems.add(system);
      }

      return unique_systems;
   }

   process_pending_systems_internal() {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      let structure_changed = false;

      /// #if LOGGER_HAS_TRACE
      SCRATCH_ADDED_NAMES.length = 0;
      SCRATCH_REMOVED_NAMES.length = 0;

      if (
         this.pending_additions.size > 0 ||
         this.pending_removals.size > 0
      ) {
         logger.trace(`processing pending systems. removals: ${this.pending_removals.size}, additions: ${this.pending_additions.size}`);
      }
      /// #endif

      if (this.pending_removals.size > 0) {
         for (const system_to_remove of this.pending_removals) {

            /// #if LOGGER_HAS_TRACE
            SCRATCH_REMOVED_NAMES.push(system_to_remove.constructor.name);
            /// #endif

            for (const schedule_systems of this.systems_by_schedule.values()) {
               let changed = false;

               SCRATCH_SORT_ENTRIES.length = 0;

               for (const entry of schedule_systems) {
                  if (entry.system !== system_to_remove) {
                     SCRATCH_SORT_ENTRIES.push(entry);
                  } else {
                     changed = true;
                  }
               }

               if (changed) {
                  structure_changed = true;

                  schedule_systems.clear();

                  for (let i = 0; i < SCRATCH_SORT_ENTRIES.length; i++) {
                     schedule_systems.add(SCRATCH_SORT_ENTRIES[i]!);
                  }
               }
            }
         }

         this.pending_removals.clear();
      }

      if (this.pending_additions.size > 0) {
         for (const [system, { schedules, order }] of this.pending_additions) {

            /// #if LOGGER_HAS_TRACE
            SCRATCH_ADDED_NAMES.push(system.constructor.name);
            /// #endif

            for (const schedule of schedules) {
               if (!this.systems_by_schedule.has(schedule)) {
                  this.systems_by_schedule.set(schedule, new Set());
               }

               const schedule_systems = this.systems_by_schedule.get(schedule)!;

               let already_exists = false;

               for (const entry of schedule_systems) {
                  if (entry.system === system) {
                     already_exists = true;

                     break;
                  }
               }

               if (!already_exists) {
                  structure_changed = true;

                  SCRATCH_SORT_ENTRIES.length = 0;

                  for (const entry of schedule_systems) {
                     SCRATCH_SORT_ENTRIES.push(entry);
                  }

                  SCRATCH_SORT_ENTRIES.push({ system, order });
                  SCRATCH_SORT_ENTRIES.sort((a, b) => a.order - b.order);

                  schedule_systems.clear();

                  for (let i = 0; i < SCRATCH_SORT_ENTRIES.length; i++) {
                     schedule_systems.add(SCRATCH_SORT_ENTRIES[i]!);
                  }
               }
            }
         }

         this.pending_additions.clear();
      }

      /// #if LOGGER_HAS_TRACE
      if (structure_changed) {
         const removed_names = SCRATCH_REMOVED_NAMES.join(', ');
         const added_names = SCRATCH_ADDED_NAMES.join(', ');

         if (SCRATCH_REMOVED_NAMES.length > 0) {
            logger.trace(`system schedule structure updated due to removal of: ${SCRATCH_REMOVED_NAMES.length === 1 ? removed_names : `[${removed_names}]`}`);
         }

         if (SCRATCH_ADDED_NAMES.length > 0) {
            logger.trace(`system schedule structure updated due to addition of: ${SCRATCH_ADDED_NAMES.length === 1 ? added_names : `[${added_names}]`}`);
         }
      }
      /// #endif
   }

   async initialize_system_internal(
      world: IWorld,
      //
      system: System
   ): Promise<void> {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      if (this.initialized_systems.has(system)) {
         return;
      }

      try {
         system.z_$locals_init(world);

         let result: boolean | void = true;

         if (system.initialize) {
            result = await system.initialize(world);
         }

         if (result === false) {
            const message = `system '${system.constructor.name}' in plugin '${this.z_$owner_plugin.constructor.name}' returned false on initialize`;

            logger.critical(message);
            throw new Error(message);
         }

         this.initialized_systems.add(system);

         const current_schedule = this.z_$world.storage.get(ResourceCurrentSchedule)?.data ?? Schedule.FixedUpdateFlush;
         const event_writer = this.z_$world.storage_backend.event_get_writer(EventSystemInitialized, current_schedule);

         event_writer.send({
            system_name: system.constructor.name
         });
      } catch (e) {
         const message = `error initializing system '${system.constructor.name}' in plugin '${this.z_$owner_plugin.constructor.name}': ${e.message}`;

         logger.critical(message);
         throw new Error(message, { cause: e });
      }
   }

   async cleanup_system_internal(
      world: IWorld,
      system: System
   ): Promise<void> {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      if (this.cleaned_up_systems.has(system)) {
         return;
      }

      try {
         if (system.cleanup) {
            await system.cleanup(world);
         }

         system.z_$locals_free();

         this.cleaned_up_systems.add(system);
         this.initialized_systems.delete(system);

         const current_schedule = this.z_$world.storage.get(ResourceCurrentSchedule)?.data ?? Schedule.FixedUpdateFlush;
         const event_writer = this.z_$world.storage_backend.event_get_writer(EventSystemCleaned, current_schedule);

         event_writer.send({
            system_name: system.constructor.name
         });
      } catch (e) {
         {
            const message = `error cleaning up system '${system.constructor.name}' in plugin '${this.z_$owner_plugin.constructor.name}': ${e.message}`;

            logger.critical(message);
            throw new Error(message, { cause: e });
         }
      }
   }

   has_system(
      target_name: string
   ): boolean {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      logger.trace(`checking existence of system type: ${target_name}`);

      for (const schedule_systems of this.systems_by_schedule.values()) {
         for (const { system } of schedule_systems) {
            if (system.constructor.name === target_name) {
               return true;
            }
         }
      }

      for (const system of this.pending_additions.keys()) {
         if (system.constructor.name === target_name) {
            return true;
         }
      }

      logger.trace(`system type ${target_name} not found`);

      return false;
   }

   validate_dependencies(
      caller_name: string,
      dependencies?: SystemDependencies
   ): void {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      logger.trace(`validating dependencies for system: ${caller_name}`);

      if (dependencies?.components) {
         logger.trace(`checking component dependencies for ${caller_name}...`);

         const cache = this.z_$resource_check_dependencies_component.data.emplace(caller_name);

         for (const ctor of dependencies.components) {
            const id = get_component_id(ctor);

            if (!cache.has(id)) {
               /// #if IS_SAFETY_ENABLED
               if (!this.z_$world.component_is_registered(ctor)) {
                  {
                     const message = `system dependency error for '${caller_name}': required component '${ctor.name}' (id ${id}) is not registered in the world (no entity currently has this component)`;

                     logger.critical(message);
                     throw new Error(message);
                  }
               }
               /// #endif

               cache.add(id);
            }
         }
      }
   }

   clear(): void {
      this.pending_additions.clear();
      this.pending_removals.clear();
      this.systems_by_schedule.clear();
      this.initialized_systems.clear();
      this.cleaned_up_systems.clear();
   }
}