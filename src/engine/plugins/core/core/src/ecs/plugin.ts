import { default_logger } from '@eldritch-engine/logger-core/logger';

import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';

import { SystemUpdateWorldTransforms } from '@self/ecs/systems/update_world_transforms';

export class PluginCore3D extends Plugin {
   async build(): Promise<boolean> {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      logger.trace(`building ${PluginCore3D.name}`);

      await this.scheduler.system_add_multiple([
         [Schedule.FixedUpdate, new SystemUpdateWorldTransforms()],
      ]);

      logger.trace(`added ${SystemUpdateWorldTransforms.name}`);

      return true;
   }
}