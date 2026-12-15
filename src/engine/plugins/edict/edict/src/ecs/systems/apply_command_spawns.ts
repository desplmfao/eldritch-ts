import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { IWorld } from '@eldritch-engine/ecs-core/types/world';
import { System } from '@eldritch-engine/ecs-core/types/system';
import type { Res } from '@eldritch-engine/ecs-core/types/markers';

import { ResourceCommandBuffer } from '@eldritch-engine/ecs-core/ecs/resources/command_buffer';

import { ComponentName } from '@self/ecs/components/name';

export class SystemApplyCommandSpawns extends System {
   override order = 11;

   async update(
      world: IWorld,
      //
      cmd_buffer: Res<ResourceCommandBuffer>
   ): Promise<void> {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      if (
         !cmd_buffer.command_spawn_commands ||
         cmd_buffer.command_spawn_commands.length === 0
      ) {
         return;
      }

      const commands_to_process = [...cmd_buffer.command_spawn_commands];
      cmd_buffer.command_spawn_commands = [];

      for (const root_definition of commands_to_process) {
         let command_identity = 'anonymous';

         if (root_definition.components) {
            const name_def = root_definition.components
               .find((def) => def[0] === ComponentName);

            if (
               name_def
               && name_def[1]
               && 'value' in name_def[1]
            ) {
               command_identity = String(name_def[1].value);
            }
         }

         try {
            logger.trace(`processing deferred command tree spawn for: '${command_identity}'`);

            await world.command_spawn_direct(root_definition);
         } catch (e) {
            const error_prefix = `failed to process recursive command spawn definition for '${command_identity}'`;
            const error_details = e instanceof Error ? e.message : String(e);
            const message = `${error_prefix}\ndetails: ${error_details}`;

            logger.critical(message);
            throw new Error(message, { cause: e });
         }
      }
   }
}