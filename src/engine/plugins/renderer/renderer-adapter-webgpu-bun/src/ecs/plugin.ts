import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';

// TODO: read the 2d adapter todo.
export class PluginRenderer3DAdapterWebgpuBun extends Plugin {
   async build() {
      return true;
   }

   override async remove() {
      // @ts-expect-error
      delete globalThis.navigator;
   }
}