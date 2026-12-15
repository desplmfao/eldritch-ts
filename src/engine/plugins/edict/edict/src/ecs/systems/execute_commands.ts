import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { IWorld } from '@eldritch-engine/ecs-core/types/world';
import { System } from '@eldritch-engine/ecs-core/types/system';
import type { Query, Added } from '@eldritch-engine/ecs-core/types/markers';

import { ComponentCommandInvocation } from '@self/ecs/components/runtime/command_invocation';
import { ComponentCurrentlyExecuted } from '@self/ecs/components/markers/currently_executed';

export class SystemExecuteCommands extends System {
   override order = -1;

   async update(
      world: IWorld,
      //
      invocation_entities: Query<ComponentCommandInvocation, [Added<ComponentCommandInvocation>]>
   ) {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      for (const [, [invocation]] of invocation_entities) {
         const target_id = invocation.target_entity_id;

         if (world.entity_is_alive(target_id)) {
            logger.trace(`marking command entity '${target_id}' for execution`);

            await world.component_add_multiple_direct(target_id, [[ComponentCurrentlyExecuted, {}]]);
         } else {
            logger.trace(`cannot execute command: target entity '${target_id}' is no longer alive`);
         }
      }
   }
}