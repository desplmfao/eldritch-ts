'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/backends/ecs-storage-backend-archetype/src/operations/state.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { IEventWriter } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import type { ResourceCommandBuffer } from '@eldritch-engine/ecs-core/ecs/resources/command_buffer';
import { ResourceStateRegistry, type ResourceWorldTick } from '@eldritch-engine/ecs-core/ecs/resources/core';
import type { EventStateChanged } from '@eldritch-engine/ecs-core/ecs/events/core_events';

export function state_in(
   r_state_registry: ResourceStateRegistry,
   //
   state_id: number,
   value: number
): boolean {
   const container = r_state_registry.states.get(state_id);

   return container?.current === value;
}

export function state_just_entered(
   r_state_registry: ResourceStateRegistry,
   r_world_tick: ResourceWorldTick,
   //
   state_id: number,
   value: number
): boolean {
   const container = r_state_registry.states.get(state_id);

   return container != null
      && container.current === value
      && container.change_tick === r_world_tick.data;
}

export function state_just_exited(
   r_state_registry: ResourceStateRegistry,
   r_world_tick: ResourceWorldTick,
   //
   state_id: number,
   value: number
): boolean {
   const container = r_state_registry.states.get(state_id);

   return container != null
      && container.previous === value
      && container.change_tick === r_world_tick.data;
}

export function state_set_defer(
   r_command_buffer: ResourceCommandBuffer,
   //
   state_id: number,
   value: number
): void {
   const buffer = r_command_buffer.get_current_buffer();

   buffer.state_changes.set(state_id, value);
}

export function state_set_direct(
   r_state_registry: ResourceStateRegistry,
   r_world_tick: ResourceWorldTick,
   //
   writer_state_registry_changed: IEventWriter<EventStateChanged>,
   //
   state_id: number,
   value: number
): void {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   let container = r_state_registry.states.get(state_id);

   if (!container) {
      container = r_state_registry.states.emplace(state_id);
      container.current = value;
      container.previous = value;
      container.change_tick = r_world_tick.data;

      logger.trace(`initialized state machine ${state_id} to ${value}`);

      writer_state_registry_changed.send({
         state_id,
         previous_value: value,
         current_value: value
      });

      return;
   }

   if (container.current === value) {
      return;
   }

   const previous = container.current;
   container.previous = previous;
   container.current = value;
   container.change_tick = r_world_tick.data;

   logger.trace(`state machine ${state_id} transitioned: ${previous} -> ${value} (tick ${r_world_tick.data})`);

   writer_state_registry_changed.send({
      state_id,
      previous_value: previous,
      current_value: value
   });
}