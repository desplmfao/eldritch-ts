'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/parts/system_sets.ts
 */

import { describe, it, expect, before_each, mock, after_each } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';

import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import { SystemSet } from '@eldritch-engine/ecs-core/types/system_set';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

export class SetInput extends SystemSet { }
export class SetPhysics extends SystemSet { }
export class SetRendering extends SystemSet { }

export class SysInput extends System {
   update = mock(() => { });
}

export class SysPhysics extends System {
   update = mock(() => { });
}

export class SysRender extends System {
   update = mock(() => { });
}

export class SysGeneric extends System {
   update = mock(() => { });
}

export class SysPre extends System {
   update = mock(() => { });
}

export class TestPlugin extends Plugin {
   build = async () => true;
}

export class SetA extends SystemSet { }
export class SetB extends SystemSet { }

export class Sys1 extends System {
   update() { }
}

export class Sys2 extends System {
   update() { }
}

export class Sys3 extends System {
   update() { }
}

export const TEST_SYSTEM_NAMES = [
   'SysInput',
   'SysPhysics',
   'SysRender',
   'SysGeneric',
   'SysPre',
   'Sys1',
   'Sys2',
   'Sys3'
];

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('system sets', () => {
      let world: World;
      let plugin: TestPlugin;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 2
            }
         });

         plugin = new TestPlugin();

         await world.add_plugins([
            new DefaultPlugins(),
            //
            plugin
         ]);
      });

      after_each(async () => {
         await world.cleanup();
      });

      it(`should order systems correctly using 'before' constraints on sets`, async () => {
         const sys_input = new SysInput().in_set(SetInput);
         const sys_physics = new SysPhysics().in_set(SetPhysics);

         await plugin.scheduler.system_add(Schedule.FixedUpdate, sys_physics);
         await plugin.scheduler.system_add(Schedule.FixedUpdate, sys_input);

         plugin.scheduler.configure_set(SetInput, { before: [SetPhysics] });

         world.master_scheduler.rebuild_dirty_schedules();
         const plan = world.master_scheduler.get_execution_plan(Schedule.FixedUpdate);
         const names = plan
            .map(e => e.system.constructor.name)
            .filter(n => TEST_SYSTEM_NAMES.includes(n));

         expect(names).to_equal(['SysInput', 'SysPhysics']);
      });

      it(`should order systems correctly using 'after' constraints on sets`, async () => {
         const sys_physics = new SysPhysics().in_set(SetPhysics);
         const sys_render = new SysRender().in_set(SetRendering);

         await plugin.scheduler.system_add(Schedule.FixedUpdate, sys_physics);
         await plugin.scheduler.system_add(Schedule.FixedUpdate, sys_render);

         plugin.scheduler.configure_set(SetRendering, { after: [SetPhysics] });

         world.master_scheduler.rebuild_dirty_schedules();
         const plan = world.master_scheduler.get_execution_plan(Schedule.FixedUpdate);
         const names = plan
            .map(e => e.system.constructor.name)
            .filter(n => TEST_SYSTEM_NAMES.includes(n));

         expect(names).to_equal(['SysPhysics', 'SysRender']);
      });

      it('should handle transitive set dependencies (Input -> Physics -> Rendering)', async () => {
         const sys_input = new SysInput().in_set(SetInput);
         const sys_physics = new SysPhysics().in_set(SetPhysics);
         const sys_render = new SysRender().in_set(SetRendering);

         await plugin.scheduler.system_add(Schedule.FixedUpdate, sys_render);
         await plugin.scheduler.system_add(Schedule.FixedUpdate, sys_input);
         await plugin.scheduler.system_add(Schedule.FixedUpdate, sys_physics);

         plugin.scheduler.configure_set(SetInput, { before: [SetPhysics] });
         plugin.scheduler.configure_set(SetPhysics, { before: [SetRendering] });

         world.master_scheduler.rebuild_dirty_schedules();
         const plan = world.master_scheduler.get_execution_plan(Schedule.FixedUpdate);
         const names = plan
            .map(e => e.system.constructor.name)
            .filter(n => TEST_SYSTEM_NAMES.includes(n));

         expect(names).to_equal(['SysInput', 'SysPhysics', 'SysRender']);
      });

      it('should handle a system belonging to multiple sets', async () => {
         const sys_hybrid = new SysGeneric().in_set(SetInput).in_set(SetPhysics);
         const sys_render = new SysRender().in_set(SetRendering);

         await plugin.scheduler.system_add(Schedule.FixedUpdate, sys_hybrid);
         await plugin.scheduler.system_add(Schedule.FixedUpdate, sys_render);

         plugin.scheduler.configure_set(SetRendering, { after: [SetPhysics] });

         world.master_scheduler.rebuild_dirty_schedules();
         let plan = world.master_scheduler.get_execution_plan(Schedule.FixedUpdate);
         let names = plan
            .map(e => e.system.constructor.name)
            .filter(n => TEST_SYSTEM_NAMES.includes(n));

         expect(names).to_equal(['SysGeneric', 'SysRender']);

         class SetPreInput extends SystemSet { }
         const sys_pre = new SysPre().in_set(SetPreInput);

         await plugin.scheduler.system_add(Schedule.FixedUpdate, sys_pre);
         plugin.scheduler.configure_set(SetPreInput, { before: [SetInput] });

         world.master_scheduler.rebuild_dirty_schedules();
         plan = world.master_scheduler.get_execution_plan(Schedule.FixedUpdate);
         names = plan
            .map(e => e.system.constructor.name)
            .filter(n => TEST_SYSTEM_NAMES.includes(n));

         expect(names[0]).to_be(sys_pre.constructor.name);
         expect(names[1]).to_be('SysGeneric');
         expect(names[2]).to_be('SysRender');
      });

      /// #if IS_SAFETY_ENABLED
      it('should detect cycles created by set configurations', async () => {
         const sys_a = new SysInput().in_set(SetInput);
         const sys_b = new SysPhysics().in_set(SetPhysics);

         await plugin.scheduler.system_add(Schedule.FixedUpdate, sys_a);
         await plugin.scheduler.system_add(Schedule.FixedUpdate, sys_b);

         plugin.scheduler.configure_set(SetInput, { before: [SetPhysics] });
         plugin.scheduler.configure_set(SetPhysics, { before: [SetInput] });

         expect(() => world.master_scheduler.rebuild_dirty_schedules()).to_throw(/cycle detected/);
      });
      /// #endif

      it('should respect both set constraints AND explicit system dependencies', async () => {
         const s1 = new Sys1();
         const s2 = new Sys2().in_set(SetA);
         const s3 = new Sys3().in_set(SetB);

         // @ts-expect-error - hacking internal dep for test setup
         s2.dependencies = {
            systems: [Sys1]
         };

         await plugin.scheduler.system_add(Schedule.FixedUpdate, s1);
         await plugin.scheduler.system_add(Schedule.FixedUpdate, s2);
         await plugin.scheduler.system_add(Schedule.FixedUpdate, s3);

         plugin.scheduler.configure_set(SetA, { before: [SetB] });
         world.master_scheduler.rebuild_dirty_schedules();
         const plan = world.master_scheduler.get_execution_plan(Schedule.FixedUpdate);
         const names = plan
            .map(e => e.system.constructor.name)
            .filter(n => TEST_SYSTEM_NAMES.includes(n));

         expect(names).to_equal(['Sys1', 'Sys2', 'Sys3']);
      });
   });
}