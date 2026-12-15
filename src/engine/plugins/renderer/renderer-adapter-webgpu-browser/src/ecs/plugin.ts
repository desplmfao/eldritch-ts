import type { IWorld } from '@eldritch-engine/ecs-core/types/world';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';

export class PluginRenderer3DAdapterBrowserWebgpu extends Plugin {
   async build(world: IWorld) {
      return true;
   }
}