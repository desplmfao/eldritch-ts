'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict/src/ecs/systems/events/relationship/alias/aliased_by_removed.ts
 */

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