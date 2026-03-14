'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/parts/master_scheduler.ts
 */

import { describe, it, expect, before_each, after_each, mock } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';

import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';

export class SysA extends System {
   update = mock(() => { });
}

export class SysB extends System {
   override dependencies = {
      systems: [SysA]
   };

   update = mock(() => { });
}

export class SysC extends System {
   override dependencies = {
      systems: [SysB]
   };

   update = mock(() => { });
}

export class SysD extends System {
   override order = 1;

   update = mock(() => { });
}

export class SysE extends System {
   override order = 0;

   update = mock(() => { });
}

export class CycleA extends System {
   override dependencies = {
      systems: [CycleC]
   };

   update = mock(() => { });
}

export class CycleB extends System {
   override dependencies = {
      systems: [CycleA]
   };

   update = mock(() => { });
}

export class CycleC extends System {
   override dependencies = {
      systems: [CycleB]
   };

   update = mock(() => { });
}

export class PluginA extends Plugin {
   build = async () => true;
}

export class PluginB extends Plugin {
   override dependencies = [PluginA];

   build = async () => true;
}

export class PluginC extends Plugin {
   override dependencies = [PluginB];

   build = async () => true;
}

export class PluginCycle extends Plugin {
   build = async () => true;
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('master scheduler', () => {
      let world: World;

      let plugin_a: PluginA;
      let plugin_b: PluginB;
      let plugin_c: PluginC;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 2
            }
         });

         plugin_a = new PluginA();
         plugin_b = new PluginB();
         plugin_c = new PluginC();
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('should correctly build an execution plan based on system dependencies', async () => {
         const sys_a = new SysA();
         const sys_b = new SysB();
         const sys_c = new SysC();

         await world.add_plugins([plugin_a, plugin_b, plugin_c]);

         await plugin_a.scheduler.system_add(Schedule.RenderUpdate, sys_a);
         await plugin_b.scheduler.system_add(Schedule.RenderUpdate, sys_b);
         await plugin_c.scheduler.system_add(Schedule.RenderUpdate, sys_c);

         world.master_scheduler.rebuild_dirty_schedules();

         const plan = world.master_scheduler.get_execution_plan(Schedule.RenderUpdate);

         const system_names = plan.map(p => p.system.constructor.name);
         expect(system_names).to_equal(['SysA', 'SysB', 'SysC'], 'systems should follow dependency order A -> B -> C');
      });

      it('should respect the `order` property for systems at the same dependency level', async () => {
         const sys_d = new SysD();
         const sys_e = new SysE();

         await world.add_plugin(plugin_a);

         await plugin_a.scheduler.system_add(Schedule.RenderUpdate, sys_d);
         await plugin_a.scheduler.system_add(Schedule.RenderUpdate, sys_e);

         world.master_scheduler.rebuild_dirty_schedules();

         const plan = world.master_scheduler.get_execution_plan(Schedule.RenderUpdate);

         const system_names = plan.map(p => p.system.constructor.name);
         expect(system_names).to_equal(['SysE', 'SysD'], 'SysE (order 0) should run before SysD (order 1)');
      });

      /// #if IS_SAFETY_ENABLED
      it('should throw an error when a dependency cycle is detected', async () => {
         const cycle_plugin = new PluginCycle();
         await world.add_plugin(cycle_plugin);

         await cycle_plugin.scheduler.system_add(Schedule.RenderUpdate, new CycleA());
         await cycle_plugin.scheduler.system_add(Schedule.RenderUpdate, new CycleB());
         await cycle_plugin.scheduler.system_add(Schedule.RenderUpdate, new CycleC());

         const build_plan = () => world.master_scheduler.rebuild_dirty_schedules();

         expect(build_plan).to_throw(/cycle detected in schedule RenderUpdate/, 'should detect and throw for circular deps');
      });
      /// #endif

      it('should ignore dependencies on systems not in the same schedule', async () => {
         const sys_a = new SysA();
         const sys_b_dep_a = new SysB();

         await world.add_plugins([plugin_a, plugin_b]);

         await plugin_a.scheduler.system_add(Schedule.RenderUpdate, sys_a);
         await plugin_b.scheduler.system_add(Schedule.FixedUpdate, sys_b_dep_a);

         world.master_scheduler.rebuild_dirty_schedules();

         const update_plan = world.master_scheduler.get_execution_plan(Schedule.RenderUpdate);
         expect(update_plan.length).to_be(1, 'only one system in RenderUpdate');
         expect(update_plan[0]?.system).to_be(sys_a, 'sys_a found in RenderUpdate');

         const fixed_update_plan = world.master_scheduler.get_execution_plan(Schedule.FixedUpdate);
         expect(fixed_update_plan.length).to_be(1, 'only one system in FixedUpdate');
         expect(fixed_update_plan[0]?.system).to_be(sys_b_dep_a, 'sys_b found in FixedUpdate despite cross-schedule dependency string');
      });
   });
}