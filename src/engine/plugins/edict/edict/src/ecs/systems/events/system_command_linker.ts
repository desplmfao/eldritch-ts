'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict/src/ecs/systems/events/system_command_linker.ts
 */

import { System } from '@eldritch-engine/ecs-core/types/system';
import type { Res, EventReader } from '@eldritch-engine/ecs-core/types/markers';
import { entity_id_none } from '@eldritch-engine/ecs-core/types/entity';

import { EventComponentAdded, EventComponentRemoved } from '@eldritch-engine/ecs-core/ecs/events/core_events';

import { ComponentCompiledCommand } from '@self/ecs/components/runtime/compiled_command';
import { ResourceSystemCommandRegistry } from '@self/ecs/resources/system_command_registry';

export class SystemCommandLinker extends System {
   async update(
      added_events: EventReader<EventComponentAdded>,
      removed_events: EventReader<EventComponentRemoved>,
      //
      registry: Res<ResourceSystemCommandRegistry>
   ) {
      for (const event of added_events) {
         if (!(event.component instanceof ComponentCompiledCommand)) {
            continue;
         }

         const component = event.component as ComponentCompiledCommand;
         const affected_systems = registry.get_systems_for_path(component.full_path);

         if (
            !affected_systems
            || affected_systems.size === 0
         ) {
            continue;
         }

         for (const system of affected_systems) {
            system.z_$update_target_id(event.entity_id);
         }
      }

      for (const event of removed_events) {
         if (event.is_overwrite) {
            continue;
         }

         if (!(event.component instanceof ComponentCompiledCommand)) {
            continue;
         }

         const component = event.component as ComponentCompiledCommand;
         const affected_systems = registry.get_systems_for_path(component.full_path);

         if (
            !affected_systems
            || affected_systems.size === 0
         ) {
            continue;
         }

         for (const system of affected_systems) {
            if (system.target_command_id === event.entity_id) {
               system.z_$update_target_id(entity_id_none);
            }
         }
      }
   }
}