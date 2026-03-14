'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/parts/scheduler.ts
 */

import { describe, it, expect, before_each, mock, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { World } from '@eldritch-engine/ecs-core/world';

import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import { Scheduler } from '@eldritch-engine/ecs-core/scheduler';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import { Component } from '@eldritch-engine/ecs-core/types/component';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import { System } from '@eldritch-engine/ecs-core/types/system';
import type { EventReader } from '@eldritch-engine/ecs-core/types/markers';

import {
   ResourceDeltaTimeLogical,
   ResourceDeltaTimeRender
} from '@eldritch-engine/ecs-core/ecs/resources/core';

import {
   EventSystemCleaned,
   EventSystemCreated,
   EventSystemInitialized,
   EventSystemStopped
} from '@eldritch-engine/ecs-core/ecs/events/core_events';

import { DefaultPlugins, register_in_all_flush_schedules } from '@eldritch-engine/ecs-core/ecs/default_plugins';

let execution_order: string[] = [];

@Reflectable()
export class ComponentX extends Component { }

export class SystemA extends System {
   override order = 1;

   update = mock(async () => {
      execution_order.push('UpdateA');
   });

   override initialize = mock(async () => {
      execution_order.push('InitA');

      return true;
   });

   override cleanup = mock(async () => {
      execution_order.push('CleanupA');

      return true;
   });
}

export class SystemB extends System {
   override order = 0;

   update = mock(async () => {
      execution_order.push('UpdateB');
   });

   override initialize = mock(async () => {
      execution_order.push('InitB');

      return true;
   });

   override cleanup = mock(async () => {
      execution_order.push('CleanupB');

      return true;
   });
}

export class SystemC extends System {
   override dependencies = {
      systems: [SystemA]
   };

   update = mock(async () => {
      execution_order.push('UpdateC');
   });

   override initialize = mock(async () => {
      execution_order.push('InitC');

      return true;
   });

   override cleanup = mock(async () => {
      execution_order.push('CleanupC');

      return true;
   });
}

export class SystemWithCompDep extends System {
   override dependencies = {
      components: [ComponentX]
   };

   update = mock(async () => {
      execution_order.push('UpdateCompDep');
   });

   override initialize = mock(async () => true);
   override cleanup = mock(async () => true);
}

export class SystemDoesNotExist extends System {
   update() { }
}

export class PluginTest extends Plugin {
   build = async () => true;
}

export class SystemCreatedCollector extends System {
   static events: EventSystemCreated[] = [];

   update(reader: EventReader<EventSystemCreated>) {
      for (const event of reader) {
         SystemCreatedCollector.events.push(event);
      }
   }
}
export class SystemStoppedCollector extends System {
   static events: EventSystemStopped[] = [];

   update(reader: EventReader<EventSystemStopped>) {
      for (const event of reader) {
         SystemStoppedCollector.events.push(event);
      }
   }
}
export class SystemInitializedCollector extends System {
   static events: EventSystemInitialized[] = [];

   update(reader: EventReader<EventSystemInitialized>) {
      for (const event of reader) {
         SystemInitializedCollector.events.push(event);
      }
   }
}
export class SystemCleanedCollector extends System {
   static events: EventSystemCleaned[] = [];

   update(reader: EventReader<EventSystemCleaned>) {
      for (const event of reader) {
         SystemCleanedCollector.events.push(event);
      }
   }
}

export class PluginEventCollector extends Plugin {
   async build() {
      await register_in_all_flush_schedules(
         this.scheduler,
         [
            new SystemCreatedCollector(),
            new SystemStoppedCollector(),
            new SystemInitializedCollector(),
            new SystemCleanedCollector()
         ]
      );

      return true;
   }
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('scheduler', () => {
      let scheduler: Scheduler;
      let world: World;
      let plugin: PluginTest;

      before_each(async () => {
         world = new World({ storage_backend });
         plugin = new PluginTest();

         await world.add_plugins([
            new DefaultPlugins(),
            //
            plugin,
            new PluginEventCollector()
         ]);

         scheduler = plugin.scheduler;

         await world.initialize();

         await world.update(Schedule.FixedUpdateFlush);

         world.component_is_registered = mock(world.component_is_registered);
         execution_order = [];

         SystemCreatedCollector.events = [];
         SystemStoppedCollector.events = [];
         SystemInitializedCollector.events = [];
         SystemCleanedCollector.events = [];
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('should add a system to pending additions and fire event', async () => {
         const sys_a = new SystemA();
         await scheduler.system_add(Schedule.FixedUpdate, sys_a);

         expect(scheduler.pending_additions.has(sys_a)).to_be(true, 'system should be in pending map');
         expect(scheduler.pending_additions.get(sys_a)?.schedules).to_equal([Schedule.FixedUpdate], 'schedules match');

         await world.update(Schedule.FixedUpdateFlush);

         const has_event = SystemCreatedCollector.events.some(e => e.system_name === sys_a.constructor.name);
         expect(has_event).to_be(true, 'created event should fire for SystemA');
      });

      it('should process pending additions when a schedule runs', async () => {
         const sys_a = new SystemA();
         await scheduler.system_add(Schedule.RenderUpdate, sys_a);
         scheduler.process_pending_systems_internal();

         expect(scheduler.pending_additions.size).to_be(0, 'pending list should clear');
         const active_systems = scheduler.systems_by_schedule.get(Schedule.RenderUpdate);
         expect(active_systems).to_be_defined('schedule set should exist');
         expect([...active_systems!].some(e => e.system === sys_a)).to_be(true, 'system should be active');
      });

      it('should add a system for removal and fire event', async () => {
         const sys_a = new SystemA();
         await scheduler.system_add(Schedule.RenderUpdate, sys_a);
         scheduler.process_pending_systems_internal();

         await scheduler.system_remove(sys_a);
         expect(scheduler.pending_removals.has(sys_a)).to_be(true, 'should be in pending removals');

         await world.update(Schedule.FixedUpdateFlush);

         const has_event = SystemStoppedCollector.events.some(e => e.system_name === sys_a.constructor.name);
         expect(has_event).to_be(true, 'stopped event should fire for SystemA');
      });

      it('should remove system from pending addition if remove called before processing', async () => {
         const sys_a = new SystemA();

         await scheduler.system_add(Schedule.RenderUpdate, sys_a);

         expect(scheduler.pending_additions.has(sys_a)).to_be(true, 'sanity check: pending addition');

         await scheduler.system_remove(sys_a);

         expect(scheduler.pending_additions.has(sys_a)).to_be(false, 'should be removed from pending addition');
         expect(scheduler.pending_removals.has(sys_a)).to_be(false, 'should NOT be in pending removals (was never active)');

         await world.update(Schedule.FixedUpdateFlush);

         const created_event = SystemCreatedCollector.events.find(e => e.system_name === sys_a.constructor.name);
         expect(created_event).to_be_defined('created event fires immediately on add');

         const stopped_event = SystemStoppedCollector.events.find(e => e.system_name === sys_a.constructor.name);
         expect(stopped_event).to_be_defined('stopped event fires immediately on remove');

         await world.update(Schedule.RenderUpdate, 0.1);
         expect(sys_a.update).not.to_have_been_called('system should not have run');
      });

      it('should process pending removals when a schedule runs', async () => {
         const sys_a = new SystemA();

         await scheduler.system_add(Schedule.RenderUpdate, sys_a);
         scheduler.process_pending_systems_internal();
         await scheduler.system_remove(sys_a);

         expect(scheduler.pending_removals.size).to_be(1, 'one removal pending');

         sys_a.update.mock_clear();
         scheduler.process_pending_systems_internal();

         expect(scheduler.pending_removals.size).to_be(0, 'removal processed');
         const active_systems = scheduler.systems_by_schedule.get(Schedule.RenderUpdate);

         expect([...(active_systems || [])].some(e => e.system === sys_a)).to_be(false, 'system no longer in active set');
      });


      it('should run systems in correct order', async () => {
         const sys_a = new SystemA();
         const sys_b = new SystemB();

         await scheduler.system_add(Schedule.FixedUpdate, sys_a);
         await scheduler.system_add(Schedule.FixedUpdate, sys_b);
         await world.initialize();
         await world.tick();

         expect(execution_order).to_contain('InitA', 'InitA ran');
         expect(execution_order).to_contain('InitB', 'InitB ran');

         const update_b_index = execution_order.indexOf('UpdateB');
         const update_a_index = execution_order.indexOf('UpdateA');

         expect(update_b_index).to_be_greater_than(-1, 'UpdateB found');
         expect(update_a_index).to_be_greater_than(-1, 'UpdateA found');
         expect(update_b_index).to_be_less_than(update_a_index, 'SysB (order 0) should run before SysA (order 1)');
      });

      it('should call initialize on world.initialize() and fire events', async () => {
         const sys_a = new SystemA();
         const sys_b = new SystemB();

         await scheduler.system_add(Schedule.RenderUpdate, sys_a);
         await scheduler.system_add(Schedule.FixedUpdate, sys_b);

         await world.initialize();
         await world.update(Schedule.StartupFlush);

         expect(sys_a.initialize).to_have_been_called_times(1, 'InitA called');
         expect(sys_b.initialize).to_have_been_called_times(1, 'InitB called');

         const a_init_event = SystemInitializedCollector.events.find(e => e.system_name === sys_a.constructor.name);
         const b_init_event = SystemInitializedCollector.events.find(e => e.system_name === sys_b.constructor.name);

         expect(a_init_event).to_be_defined('A initialized event');
         expect(b_init_event).to_be_defined('B initialized event');

         expect(execution_order).to_contain('InitA');
         expect(execution_order).to_contain('InitB');

         execution_order = [];
         sys_a.initialize.mock_clear();
         sys_b.initialize.mock_clear();
         SystemInitializedCollector.events = [];

         await world.initialize();

         expect(sys_a.initialize).not.to_have_been_called('should not re-initialize');
         expect(sys_b.initialize).not.to_have_been_called('should not re-initialize');
         expect(execution_order).to_equal([], 'no hooks ran on second init');
      });

      it('should call cleanup on world.cleanup() and fire events', async () => {
         const sys_a = new SystemA();

         await scheduler.system_add(Schedule.RenderUpdate, sys_a);
         await world.initialize();
         execution_order = [];
         await world.cleanup();

         expect(sys_a.cleanup).to_have_been_called_times(1, 'cleanup hook ran');

         expect(execution_order).to_equal(['CleanupA'], 'correct cleanup sequence');
         expect(scheduler.systems_by_schedule.size).to_be(0, 'active systems cleared after cleanup');
      });

      it('should validate and pass with existing system dependency', async () => {
         await scheduler.system_add(Schedule.RenderUpdate, new SystemA());
         expect(await scheduler.system_add(Schedule.RenderUpdate, new SystemC())).to_be(true, 'SystemC should register with dependency on SystemA');
      });

      /// #if IS_SAFETY_ENABLED
      it('should validate and throw on missing component dependency', async () => {
         expect(scheduler.system_add(Schedule.RenderUpdate, new SystemWithCompDep())).rejects.to_throw(
            new RegExp(`system dependency error for '${SystemWithCompDep.name}': required component '${ComponentX.name}' .* is not registered in the world`),
            'should enforce required components for systems'
         );

         expect(world.component_is_registered).to_have_been_called_with(ComponentX);
      });

      it('should validate and pass with existing component dependency', async () => {
         (world.component_is_registered as any).mock_implementation((ctor: any) => {
            return ctor === ComponentX;
         });

         expect(await scheduler.system_add(Schedule.RenderUpdate, new SystemWithCompDep())).to_be(true, 'System should register if component found');
         expect(world.component_is_registered).to_have_been_called_with(ComponentX);
      });
      /// #endif

      it('should get an active system instance', async () => {
         const sys_a = new SystemA();

         await scheduler.system_add(Schedule.RenderUpdate, sys_a);
         scheduler.process_pending_systems_internal();

         expect(scheduler.system_get(SystemA)).to_be(sys_a, 'should retrieve active system instance');
      });

      it('should get a pending system instance', async () => {
         const sys_a = new SystemA();

         await scheduler.system_add(Schedule.RenderUpdate, sys_a);

         expect(scheduler.system_get(SystemA)).to_be(sys_a, 'should retrieve pending system instance');
      });

      /// #if IS_SAFETY_ENABLED
      it('should throw when getting non-existent system', () => {
         expect(() => scheduler.system_get(SystemDoesNotExist)).to_throw(`system of type '${SystemDoesNotExist.name}' not found in scheduler`, 'should error for unknown system');
      });
      /// #endif

      it('should set DELTA_TIME_LOGICAL for fixed schedules', async () => {
         await scheduler.system_add(Schedule.FixedUpdate, new SystemA());
         await world.update(Schedule.FixedUpdate, 0.016);

         expect(world.storage.get(ResourceDeltaTimeLogical)?.data.valueOf()).to_be_close_to(0.016, 5, 'logical dt set');
         expect(world.storage.get(ResourceDeltaTimeRender)?.data.valueOf()).to_be(-1, 'render dt unchanged');
      });

      it('should set DELTA_TIME_RENDER for render schedules', async () => {
         await scheduler.system_add(Schedule.RenderUpdate, new SystemA());
         await world.update(Schedule.RenderUpdate, 0.033);

         expect(world.storage.get(ResourceDeltaTimeRender)?.data.valueOf()).to_be_close_to(0.033, 5, 'render dt set');
         expect(world.storage.get(ResourceDeltaTimeLogical)?.data.valueOf()).to_be(-1, 'logical dt unchanged');
      });
   });
}