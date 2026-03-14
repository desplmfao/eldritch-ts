'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/parts/reactive_subticks.ts
 */

import { describe, it, expect, before_each, after_each, spy_on, type Mock } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import type { IWorld } from '@eldritch-engine/ecs-core/types/world';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';

import { ResourceDeltaTimeLogicalReal } from '@eldritch-engine/ecs-core/ecs/resources/core';
import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';
import type { Res } from '@eldritch-engine/ecs-core/types/markers';

export class HighFreqSystem extends System {
   execution_count = 0;
   total_dt = 0;

   async update(
      r_delta_time_logical_real: Res<ResourceDeltaTimeLogicalReal>
   ) {
      this.execution_count++;
      this.total_dt += r_delta_time_logical_real?.data ?? 0;
   }
}

export class TestReactivePlugin extends Plugin {
   system = new HighFreqSystem();

   async build() {
      await this.scheduler.system_add(Schedule.Subtick, this.system);

      return true;
   }
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('true reactive subticks', () => {
      let world: World;
      let plugin: TestReactivePlugin;
      let mock_now = 1000;
      let perf_spy: Mock<any>;

      before_each(async () => {
         perf_spy = spy_on(performance, 'now').mock_implementation(() => mock_now);

         world = new World({
            storage_backend,
            logger_options: {
               log_level: 2
            }
         });

         plugin = new TestReactivePlugin();

         await world.add_plugins([
            new DefaultPlugins(),
            plugin
         ]);

         await world.initialize();
      });

      after_each(async () => {
         if (perf_spy) {
            perf_spy.mock.restore();
         }

         await world.cleanup();
      });

      it('should execute on demand with correct fractional delta time', async () => {
         mock_now += 10;
         await world.tick(Schedule.Subtick);

         expect(plugin.system.execution_count).to_be(1, 'system ran once');
         expect(plugin.system.total_dt).to_be_close_to(0.01, 5, 'dt should reflect exactly 10ms');

         mock_now += 5;
         await world.tick(Schedule.Subtick);

         expect(plugin.system.execution_count).to_be(2, 'system ran again');
         expect(plugin.system.total_dt).to_be_close_to(0.015, 5, 'total dt should be 10ms + 5ms');
      });

      it('should correctly partition time between main frames and reactive ticks', async () => {
         mock_now += 16.66;
         await world.tick(Schedule.FixedUpdate, 0.01666, 0.01666);

         plugin.system.total_dt = 0;

         mock_now += 2;
         await world.tick(Schedule.Subtick);

         expect(plugin.system.total_dt).to_be_close_to(0.002, 5, 'reactive tick gets 2ms');

         mock_now += 1;
         await world.tick(Schedule.Subtick);

         expect(plugin.system.total_dt).to_be_close_to(0.003, 5, 'cumulative reactive dt check');
      });
   });
}