'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/backends/ecs-storage-backend-archetype/src/ecs/plugin.ts
 */

import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import { register_in_all_flush_schedules } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import {
   SystemFlushEventsToCacheFixed,
   SystemFlushEventsToCacheRender,
   SystemCycleEventCacheFixed,
   SystemCycleEventCacheRender
} from '@self/ecs/systems/flush_events';

export class ArchetypeStorageInternalPlugin extends Plugin {
   async build() {
      await register_in_all_flush_schedules(
         this.scheduler,
         [
            new SystemFlushEventsToCacheFixed(),
            new SystemFlushEventsToCacheRender()
         ]
      );

      await this.scheduler.system_add_multiple([
         [[Schedule.FirstStartup, Schedule.FixedFirstUpdate], new SystemCycleEventCacheFixed()],
         [Schedule.RenderFirstUpdate, new SystemCycleEventCacheRender()]
      ]);

      return true;
   }
}