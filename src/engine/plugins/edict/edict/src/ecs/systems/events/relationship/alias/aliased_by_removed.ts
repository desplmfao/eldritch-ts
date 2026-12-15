import type { IWorld } from '@eldritch-engine/ecs-core/types/world';
import { System } from '@eldritch-engine/ecs-core/types/system';
import type { EventReader } from '@eldritch-engine/ecs-core/types/markers';

import { EventComponentRemoved } from '@eldritch-engine/ecs-core/ecs/events/core_events';

import { ComponentAliasedBy } from '@self/ecs/components/relationship/alias/aliased_by';

export class SystemOnAliasedByRemoved extends System {
   async update(
      world: IWorld,
      //
      events: EventReader<EventComponentRemoved>
   ): Promise<void> {
      for (const event of events) {
         if (
            event.is_overwrite
            || !(event.component instanceof ComponentAliasedBy)
         ) {
            continue;
         }

         const component = event.component as ComponentAliasedBy;

         for (const alias_entity_id of component.source_entities.values()) {
            if (world.entity_is_alive(alias_entity_id)) {
               await world.entity_delete_direct(alias_entity_id);
            }
         }
      }
   }
}