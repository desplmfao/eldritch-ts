'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/backends/ecs-storage-backend-archetype/src/ecs/systems/flush_events.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { IWorld } from '@eldritch-engine/ecs-core/types/world';
import { System } from '@eldritch-engine/ecs-core/types/system';
import type { Res } from '@eldritch-engine/ecs-core/types/markers';
import type { Event, EventConstructor } from '@eldritch-engine/ecs-core/types/event';

import {
   ResourceEventFrameCacheFixed,
   ResourceEventFrameCacheRender
} from '@self/ecs/resources/event';

import { get_event_id } from '@eldritch-engine/ecs-core/registries';

export class SystemFlushEventsToCacheFixed extends System {
   override order = -100_000_000_000;

   async update(
      world: IWorld,
      //
      cache: Res<ResourceEventFrameCacheFixed>
   ): Promise<void> {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      const known_types = world.storage_backend.event_get_known_types();
      let total_events = 0;

      for (const event_ctor of known_types) {
         const events = world.storage_backend.event_drain_channel_fixed(event_ctor) as Event[];

         if (events.length > 0) {
            const event_id = get_event_id(event_ctor as EventConstructor);
            cache.append(event_id, events);

            total_events += events.length;
         }
      }

      /// #if LOGGER_HAS_TRACE
      if (total_events > 0) {
         logger.trace(`flushed ${total_events} fixed events to cache`);
      }
      /// #endif
   }
}

export class SystemFlushEventsToCacheRender extends System {
   override order = -100_000_000_000;

   async update(
      world: IWorld,
      //
      cache: Res<ResourceEventFrameCacheRender>
   ): Promise<void> {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      const known_types = world.storage_backend.event_get_known_types();
      let total_events = 0;

      for (const event_ctor of known_types) {
         const events = world.storage_backend.event_drain_channel_render(event_ctor) as Event[];

         if (events.length > 0) {
            const event_id = get_event_id(event_ctor as EventConstructor);
            cache.append(event_id, events);

            total_events += events.length;
         }
      }

      if (total_events > 0) {
         logger.trace(`flushed ${total_events} render events to cache`);
      }
   }
}

export class SystemCycleEventCacheFixed extends System {
   override order = -900_000_000_000;

   async update(
      world: IWorld,
      //
      cache: Res<ResourceEventFrameCacheFixed>
   ): Promise<void> {
      cache.cycle();
   }
}

export class SystemCycleEventCacheRender extends System {
   override order = -900_000_000_000;

   async update(
      world: IWorld,
      //
      cache: Res<ResourceEventFrameCacheRender>
   ): Promise<void> {
      cache.cycle();
   }
}