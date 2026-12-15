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