import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { IWorld } from '@eldritch-engine/ecs-core/types/world';

import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';

import { ResourceBrowserInputState } from '@self/ecs/resources/browser_input_state';

import { SystemPollKeyboard } from '@self/ecs/systems/poll_keyboard';
import { SystemPollMouse } from '@self/ecs/systems/poll_mouse';
import { SystemPollGamepad } from '@self/ecs/systems/poll_gamepad';

export interface PluginInputAdapterBrowserOptions {
   /**
    * if true, receiving any dom input event will immediately trigger a world subtick
    *
    * enables near-zero latency processing but can significantly increase cpu load
    */
   eager_reactive_trigger?: boolean;
}

export class PluginInputAdapterBrowser extends Plugin {
   z_$options: PluginInputAdapterBrowserOptions;

   constructor(
      options: PluginInputAdapterBrowserOptions = {}
   ) {
      super();

      this.z_$options = options;
   }

   async build(world: IWorld) {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      if (
         typeof window === 'undefined'
         || typeof document === 'undefined'
      ) {
         logger.warn('browser input adapter cannot run in this environment (no window/document)');

         return true;
      }

      world.resource_add_direct(
         [ResourceBrowserInputState, { eager_reactive_trigger: this.z_$options.eager_reactive_trigger ?? false }]
      );

      const sys_keyboard = new SystemPollKeyboard();
      const sys_mouse = new SystemPollMouse();
      const sys_gamepad = new SystemPollGamepad();

      await this.scheduler.system_add_multiple([
         [Schedule.RenderPreUpdate, sys_keyboard],
         [Schedule.RenderPreUpdate, sys_mouse],
         [Schedule.RenderPreUpdate, sys_gamepad],
         //
         [Schedule.Subtick, sys_keyboard],
         [Schedule.Subtick, sys_mouse],
         [Schedule.Subtick, sys_gamepad],
      ]);

      return true;
   }
}