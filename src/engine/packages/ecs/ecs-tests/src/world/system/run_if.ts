'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/system/run_if.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import { Resource } from '@eldritch-engine/ecs-core/types/resource';

import { resource_exists, not, run_once } from '@eldritch-engine/ecs-core/ecs/conditions';
import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

@Reflectable()
export class Config extends Resource {
   active = true;
}

export class SysRes extends System {
   execution_count = 0;

   async update() {
      this.execution_count++;
   }
}

export class SysNot extends System {
   execution_count = 0;

   async update() {
      this.execution_count++;
   }
}

export class SysOnce extends System {
   execution_count = 0;

   async update() {
      this.execution_count++;
   }
}

export class TestPlugin extends Plugin {
   sys_res = new SysRes();
   sys_not = new SysNot();
   sys_once = new SysOnce();

   async build() {
      this.sys_res.run_if(resource_exists(Config));
      await this.scheduler.system_add(Schedule.FixedUpdate, this.sys_res);

      this.sys_not.run_if(not(resource_exists(Config)));
      await this.scheduler.system_add(Schedule.FixedUpdate, this.sys_not);

      this.sys_once.run_if(run_once());
      await this.scheduler.system_add(Schedule.FixedUpdate, this.sys_once);

      return true;
   }
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('system run conditions (run_if)', () => {
      let world: World;
      let plugin: TestPlugin;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 5
            }
         });

         plugin = new TestPlugin();

         await world.add_plugins([
            new DefaultPlugins(),
            //
            plugin
         ]);

         await world.initialize();
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('resource_exists condition should gate execution', async () => {
         await world.tick(Schedule.FixedUpdate);
         expect(plugin.sys_res.execution_count).to_be(0, 'should not run without resource');
         expect(plugin.sys_not.execution_count).to_be(1, 'should run when resource missing');

         await world.resource_add_direct([Config, {}]);
         await world.tick(Schedule.FixedUpdate);

         expect(plugin.sys_res.execution_count).to_be(1, 'should run with resource');
         expect(plugin.sys_not.execution_count).to_be(1, 'should stop running when resource present');

         world.resource_remove_direct(Config);
         await world.tick(Schedule.FixedUpdate);

         expect(plugin.sys_res.execution_count).to_be(1, 'should stop running without resource');
         expect(plugin.sys_not.execution_count).to_be(2, 'should resume running');
      });

      it('run_once condition should execute exactly one time', async () => {
         await world.tick(Schedule.FixedUpdate);
         expect(plugin.sys_once.execution_count).to_be(1, 'first run');

         await world.tick(Schedule.FixedUpdate);
         expect(plugin.sys_once.execution_count).to_be(1, 'second run skipped');

         await world.tick(Schedule.FixedUpdate);
         expect(plugin.sys_once.execution_count).to_be(1, 'third run skipped');
      });
   });
}