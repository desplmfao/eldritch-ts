import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { IWorld } from '@eldritch-engine/ecs-core/types/world';

import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';

import { ResourceAssetServer } from '@self/ecs/resources/asset_server';
import { SystemProcessAssetLoads } from '@self/ecs/systems/process_asset_loads';

export class PluginAssetsCore extends Plugin {
   async build(world: IWorld) {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      if (!world.storage.has(ResourceAssetServer)) {
         world.storage.set(ResourceAssetServer, new ResourceAssetServer());

         logger.trace(`added ${ResourceAssetServer.name}`);
      }

      await this.scheduler.system_add_multiple([
         [Schedule.RenderUpdate, new SystemProcessAssetLoads()]
      ]);

      return true;
   }
}