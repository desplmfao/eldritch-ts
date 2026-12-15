import { System } from '@eldritch-engine/ecs-core/types/system';
import type { Res, EventReader } from '@eldritch-engine/ecs-core/types/markers';

import { EventComponentAdded } from '@eldritch-engine/ecs-core/ecs/events/core_events';

import { ComponentCommandNode } from '@self/ecs/components/command_node';
import { ResourceRecompileQueue } from '@self/ecs/resources/recompile_queue';

export class SystemCompileOnNodeAdded extends System {
   async update(
      events: EventReader<EventComponentAdded>,
      //
      recompile_queue: Res<ResourceRecompileQueue>
   ): Promise<void> {
      for (const event of events) {
         if (event.component instanceof ComponentCommandNode) {
            recompile_queue.entities.add(event.entity_id);
         }
      }
   }
}