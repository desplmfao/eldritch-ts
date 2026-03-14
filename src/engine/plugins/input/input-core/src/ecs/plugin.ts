'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/input/input-core/src/ecs/plugin.ts
 */

import type { IWorld } from '@eldritch-engine/ecs-core/types/world';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';

import { ResourceInputMap } from '@self/ecs/resources/input_map';
import { ResourceActionState } from '@self/ecs/resources/action_state';
import { ResourceInputTimingConfig } from '@self/ecs/resources/input_timing_config';
import { ResourceRawInput } from '@self/ecs/resources/raw_input';
import { ResourceInputTrackingState } from '@self/ecs/resources/tracking_state';

import { SystemProcessInputEvents } from '@self/ecs/systems/process_input_events';
import { SystemInputCleanup } from '@self/ecs/systems/input_cleanup';

import { WorldInput } from '@self/api';

import type { IWorldMixin } from '@self/types/world_mixin';

declare module '@eldritch-engine/ecs-core/types/world' {
   interface IWorld extends IWorldMixin { }
}

// @ts-expect-error
declare module '@eldritch-engine/ecs-core/world' {
   interface World extends IWorldMixin { }
}

export class PluginInputCore extends Plugin {
   async build(world: IWorld) {
      world.resource_add_direct([ResourceRawInput, {}]);
      world.resource_add_direct([ResourceInputTrackingState, {}]);
      world.resource_add_direct([ResourceInputMap, {}]);
      world.resource_add_direct([ResourceActionState, {}]);
      world.resource_add_direct([ResourceInputTimingConfig, {}]);

      // @ts-expect-error - injecting via module augmentation
      world.input = new WorldInput(world);

      await this.scheduler.system_add_multiple([
         [Schedule.RenderFirstUpdate, new SystemInputCleanup()],
         //
         [Schedule.RenderFirstUpdate, new SystemProcessInputEvents()],
         [Schedule.Subtick, new SystemProcessInputEvents()]
      ]);

      return true;
   }
}