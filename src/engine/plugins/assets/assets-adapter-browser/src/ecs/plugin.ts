import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import type { Res } from '@eldritch-engine/ecs-core/types/markers';

import { ResourceAssetServer } from '@eldritch-engine/plugin-assets-core/ecs/resources/asset_server';
import { BrowserHttpSource } from '@self/browser_http_source';

export class PluginAssetsAdapterBrowser extends Plugin {
   async build(
      asset_server: Res<ResourceAssetServer>
   ): Promise<boolean> {
      const browser_source = new BrowserHttpSource('eldr');

      asset_server.add_source(browser_source);

      return true;
   }
}