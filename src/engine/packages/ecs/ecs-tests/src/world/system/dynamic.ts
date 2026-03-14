'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/system/dynamic.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { System } from '@eldritch-engine/ecs-core/types/system';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

export class SelfDestructSystem extends System {
   static run_count = 0;

   plugin_ref: DynamicPlugin;

   constructor(plugin: DynamicPlugin) {
      super();
      this.plugin_ref = plugin;
   }

   async update() {
      SelfDestructSystem.run_count++;

      await this.plugin_ref.scheduler.system_remove(this);
   }
}

export class SpawnerSystem extends System {
   plugin_ref: DynamicPlugin;

   constructor(plugin: DynamicPlugin) {
      super();

      this.plugin_ref = plugin;
   }

   async update() {
      await this.plugin_ref.scheduler.system_add(Schedule.FixedUpdate, new ChildSystem());
   }
}

export class ChildSystem extends System {
   static run_count = 0;

   async update() {
      ChildSystem.run_count++;
   }
}

export class DynamicPlugin extends Plugin {
   async build() {
      return true;
   }
}

export async function make_test(storage_backend: IWorldStorageBackend) {
   describe('dynamic system management', () => {
      let world: World;
      let plugin: DynamicPlugin;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: { log_level: 5 }
         });

         plugin = new DynamicPlugin();

         await world.add_plugins([
            new DefaultPlugins(),
            //
            plugin
         ]);

         await world.initialize();

         SelfDestructSystem.run_count = 0;
         ChildSystem.run_count = 0;
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('should allow a system to remove itself during execution', async () => {
         const sys = new SelfDestructSystem(plugin);
         await plugin.scheduler.system_add(Schedule.FixedUpdate, sys);

         await world.tick(Schedule.FixedUpdate);
         plugin.scheduler.process_pending_systems_internal();

         expect(SelfDestructSystem.run_count).to_be(1);

         await world.tick(Schedule.FixedUpdate);
         expect(SelfDestructSystem.run_count).to_be(1, 'should not run again');
      });

      it('should allow a system to add another system during execution', async () => {
         const spawner = new SpawnerSystem(plugin);
         await plugin.scheduler.system_add(Schedule.FixedUpdate, spawner);

         await world.tick(Schedule.FixedUpdate);
         plugin.scheduler.process_pending_systems_internal();

         expect(ChildSystem.run_count).to_be(0, 'child waits for next tick');

         await world.tick(Schedule.FixedUpdate);
         expect(ChildSystem.run_count).to_be(1);
      });
   });
}