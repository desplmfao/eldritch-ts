'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict/src/ecs/systems/events/compile_on_node_added.ts
 */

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