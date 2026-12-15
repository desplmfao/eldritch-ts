import { System } from '@eldritch-engine/ecs-core/types/system';
import type { Res } from '@eldritch-engine/ecs-core/types/markers';

import { ResourceAssetServer } from '@self/ecs/resources/asset_server';

/** a placeholder system that would manage the asset loading queue */
export class SystemProcessAssetLoads extends System {
   update(
      asset_server: Res<ResourceAssetServer>
   ): void {
   }
}