import { System } from '@eldritch-engine/ecs-core/types/system';
import type { Res, EventReader } from '@eldritch-engine/ecs-core/types/markers';

import { EventComponentRemoved } from '@eldritch-engine/ecs-core/ecs/events/core_events';

import { ComponentSubcommands } from '@self/ecs/components/relationship/subcommand/subcommands';
import { ResourceRecompileQueue } from '@self/ecs/resources/recompile_queue';

export class SystemCompileOnSubcommandRemoved extends System {
   async update(
      events: EventReader<EventComponentRemoved>,
      //
      recompile_queue: Res<ResourceRecompileQueue>
   ): Promise<void> {
      for (const event of events) {
         if (event.component instanceof ComponentSubcommands) {
            recompile_queue.entities.add(event.entity_id);
         }
      }
   }
}