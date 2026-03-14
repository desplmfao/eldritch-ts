'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/backends/ecs-storage-backend-archetype/src/operations/resource.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import type { IWorld } from '@eldritch-engine/ecs-core/types/world';
import type { IEventWriter } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import type { Resource, ResourceConstructor, ResourceDefinition } from '@eldritch-engine/ecs-core/types/resource';

import { MOCK_BITSET, type ResourceReactiveRegistry } from '@eldritch-engine/ecs-core/ecs/resources/reactivity';
import type { ResourceCommandBuffer } from '@eldritch-engine/ecs-core/ecs/resources/command_buffer';

import { EventResourceAdded, EventResourceRemoved } from '@eldritch-engine/ecs-core/ecs/events/core_events';

import { get_resource_id } from '@eldritch-engine/ecs-core/registries';

export function resource_add_defer(
   r_command_buffer: ResourceCommandBuffer,
   //
   definition: ResourceDefinition
): void {
   const logger = default_logger.get_namespaced_logger('<namespace>');
   const [ctor] = definition;

   const buffer = r_command_buffer.get_current_buffer();

   buffer.add_resource_commands.push(definition);
   buffer.remove_resource_commands.delete(ctor);

   logger.trace(`deferred add for resource: ${ctor.name} (thread: ${buffer.id})`);
}

export function resource_remove_defer(
   r_command_buffer: ResourceCommandBuffer,
   //
   resource_ctor: ResourceConstructor
): void {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   const buffer = r_command_buffer.get_current_buffer();

   buffer.remove_resource_commands.add(resource_ctor);

   const index = [...buffer.add_resource_commands]
      .findIndex((def) => def[0] === resource_ctor);

   if (index > -1) {
      buffer.add_resource_commands.splice(index, 1);
   }

   logger.trace(`deferred remove for resource: ${resource_ctor.name} (thread: ${buffer.id})`);
}

export function resource_add_direct(
   world: IWorld,
   allocator: IAllocator,
   //
   r_reactivity: ResourceReactiveRegistry | undefined,
   //
   writer_resource_added: IEventWriter<EventResourceAdded>,
   writer_resource_removed: IEventWriter<EventResourceRemoved>,
   //
   definition: ResourceDefinition,
   options?: {
      skip_mutation?: boolean;
   }
): void {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   const [ctor, initializer] = definition;

   const resource_name = ctor.name;
   const resource_id = get_resource_id(ctor);

   /// #if IS_SAFETY_ENABLED
   if (resource_id === -1) {
      const message = `resource ${resource_name} not found in ALL_RESOURCES registry`;

      logger.critical(message);
      throw new Error(message);
   }
   /// #endif

   const skip_mutation = options?.skip_mutation ?? false;
   const mutated_bitset = (r_reactivity && !skip_mutation) ? r_reactivity.resources_mutated : MOCK_BITSET;
   const type_id_to_pass = skip_mutation ? -1 : resource_id;

   let instance: Resource;

   instance = allocator.create(
      ctor as new (...args: unknown[]) => Resource,
      //
      mutated_bitset,
      type_id_to_pass
   );

   Object.assign(instance, initializer);

   const existing = world.storage.get(ctor);

   if (existing) {
      logger.trace(`overwriting existing resource: ${resource_name}`);

      writer_resource_removed.send({
         resource: existing,
         is_overwrite: true
      });

      if (
         r_reactivity
         && !skip_mutation
      ) {
         r_reactivity.resources_mutated.set(resource_id);
      }
   } else {
      logger.trace(`adding new resource: ${resource_name}`);

      if (
         r_reactivity
         && !skip_mutation
      ) {
         r_reactivity.resources_added.set(resource_id);
         r_reactivity.resources_mutated.set(resource_id);
      }
   }

   world.storage.set(ctor, instance);

   writer_resource_added.send({
      resource: instance,
      overwritten_resource: existing
   });
}

export function resource_remove_direct(
   world: IWorld,
   //
   r_reactivity: ResourceReactiveRegistry | undefined,
   //
   writer_resource_removed: IEventWriter<EventResourceRemoved>,
   //
   resource_ctor: ResourceConstructor
): boolean {
   const logger = default_logger.get_namespaced_logger('<namespace>');
   const existing = world.storage.get(resource_ctor);

   if (!existing) {
      return false;
   }

   logger.trace(`removing resource: ${resource_ctor.name}`);

   const resource_id = get_resource_id(resource_ctor);

   if (
      resource_id !== -1
      && r_reactivity
   ) {
      r_reactivity.resources_removed.set(resource_id);
   }

   writer_resource_removed.send({
      resource: existing,
      is_overwrite: false
   });

   world.storage.delete(resource_ctor);

   return true;
}