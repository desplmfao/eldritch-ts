'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/state/basic.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';

import { state_in, state_just_entered } from '@eldritch-engine/ecs-core/ecs/conditions';
import { ResourceWorldTick } from '@eldritch-engine/ecs-core/ecs/resources/core';
import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

export const enum MachineID {
   Main,
   Secondary
}

export const enum Flow {
   Idle,
   Running,
   Paused
}

export class GatedSystem extends System {
   run_count = 0;

   async update() {
      this.run_count++;
   }
}

export class StateTriggerSystem extends System {
   target_state?: { id: number, value: number; };

   async update(world: World) {
      if (this.target_state) {
         world.state_set_direct(this.target_state.id, this.target_state.value);

         this.target_state = undefined;
      }
   }
}

export async function make_test(storage_backend: IWorldStorageBackend) {
   describe('global state machines (with distributed enums)', () => {
      let world: World;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: { log_level: 2 }
         });

         await world.add_plugins([new DefaultPlugins()]);
         await world.initialize();
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('should set and query state directly using enums', async () => {
         world.state_set_direct(MachineID.Main, Flow.Running);

         expect(world.state_in(MachineID.Main, Flow.Running)).to_be(true);
         expect(world.state_in(MachineID.Main, Flow.Idle)).to_be(false);
         expect(world.state_in(MachineID.Secondary, Flow.Running)).to_be(false);
      });

      it('should handle deferred state transitions using enums', async () => {
         world.state_set_defer(MachineID.Main, Flow.Running);

         expect(world.state_in(MachineID.Main, Flow.Running)).to_be(false, 'should not change before flush');

         await world.update(Schedule.FixedUpdateFlush);

         expect(world.state_in(MachineID.Main, Flow.Running)).to_be(true, 'should change after flush');
      });

      it('should correctly evaluate "just entered" and "just exited" logic', async () => {
         const r_world_tick = world.storage.get(ResourceWorldTick)!;

         r_world_tick.data = 10;
         world.state_set_direct(MachineID.Main, Flow.Idle);

         r_world_tick.data = 11;
         world.state_set_direct(MachineID.Main, Flow.Running);

         expect(world.state_just_entered(MachineID.Main, Flow.Running)).to_be(true, 'entered playing at tick 11');
         expect(world.state_just_exited(MachineID.Main, Flow.Idle)).to_be(true, 'exited menu at tick 11');

         r_world_tick.data = 12;
         expect(world.state_just_entered(MachineID.Main, Flow.Running)).to_be(false, 'no longer "just" entered at tick 12');
      });

      it('should gate system execution via run conditions using enums', async () => {
         const sys = new GatedSystem();

         sys.run_if(state_in(MachineID.Main, Flow.Running));

         const plugin = new (class extends Plugin {
            async build() {
               await this.scheduler.system_add(Schedule.FixedUpdate, sys);

               return true;
            }
         })();

         await world.add_plugin(plugin);

         world.state_set_direct(MachineID.Main, Flow.Idle);
         await world.tick();
         expect(sys.run_count).to_be(0);

         world.state_set_direct(MachineID.Main, Flow.Running);
         await world.tick();
         expect(sys.run_count).to_be(1);
      });

      it('should trigger system only on entry using state_just_entered with enums', async () => {
         const sys = new GatedSystem();
         const trigger = new StateTriggerSystem();

         // @ts-expect-error
         trigger.order = -100;
         // @ts-expect-error
         sys.order = 0;

         sys.run_if(state_just_entered(MachineID.Main, Flow.Running));

         const plugin = new (class extends Plugin {
            async build() {
               await this.scheduler.system_add(Schedule.FixedUpdate, sys);
               await this.scheduler.system_add(Schedule.FixedUpdate, trigger);

               return true;
            }
         })();

         await world.add_plugin(plugin);

         world.state_set_direct(MachineID.Main, Flow.Idle);
         await world.tick();
         expect(sys.run_count).to_be(0, 'should not run in idle');

         trigger.target_state = { id: MachineID.Main, value: Flow.Running };

         await world.tick();
         expect(sys.run_count).to_be(1, 'should run on entry');

         await world.tick();
         expect(sys.run_count).to_be(1, 'should not run again (already entered)');
      });
   });
}