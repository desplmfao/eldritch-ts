import type { IWorld } from '@eldritch-engine/ecs-core/types/world';
import { System } from '@eldritch-engine/ecs-core/types/system';
import type { Res, EventReader } from '@eldritch-engine/ecs-core/types/markers';

import { EventComponentAdded, EventComponentRemoved } from '@eldritch-engine/ecs-core/ecs/events/core_events';

import { ComponentCommandNode } from '@self/ecs/components/command_node';
import { ComponentName } from '@self/ecs/components/name';
import { ComponentArgType } from '@self/ecs/components/arg_type';
import { ComponentPermission } from '@self/ecs/components/markers/permission';
import { ComponentParentCommand } from '@self/ecs/components/relationship/subcommand/parent_command';
import { ComponentAliasOf } from '@self/ecs/components/relationship/alias/alias_of';

import { ResourceRecompileQueue } from '@self/ecs/resources/recompile_queue';

export class SystemRecompileOnGraphChange extends System {
   async update(
      world: IWorld,
      //
      added_events: EventReader<EventComponentAdded>,
      removed_events: EventReader<EventComponentRemoved>,
      //
      recompile_queue: Res<ResourceRecompileQueue>
   ): Promise<void> {
      const handle_event = (entity_id: number, component: any, is_overwrite?: boolean) => {
         if (is_overwrite) {
            return;
         }

         const is_relevant_type =
            component instanceof ComponentName
            || component instanceof ComponentArgType
            || component instanceof ComponentPermission
            || component instanceof ComponentParentCommand
            || component instanceof ComponentAliasOf;

         if (!is_relevant_type) {
            return;
         }

         if (world.component_has(entity_id, ComponentCommandNode)) {
            recompile_queue.entities.add(entity_id);
         }
      };

      for (const event of added_events) {
         handle_event(event.entity_id, event.component);
      }

      for (const event of removed_events) {
         handle_event(event.entity_id, event.component, event.is_overwrite);
      }
   }
}