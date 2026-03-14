'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/history/basic.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, u32 } from '@eldritch-engine/type-utils/guerrero/markers';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { Component } from '@eldritch-engine/ecs-core/types/component';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import type { Query } from '@eldritch-engine/ecs-core/types/markers';

import { ResourceWorldTick } from '@eldritch-engine/ecs-core/ecs/resources/core';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class Position extends Component {
   x: t<u32> = 0;
}

export class MutatorSystem extends System {
   async update(query: Query<[Position]>) {
      for (const [, [pos]] of query) {
         pos.x++;
      }
   }
}

export class MultiMutatorSystem extends System {
   async update(query: Query<[Position]>) {
      for (const [, [pos]] of query) {
         pos.x += 1;
         pos.x += 1;
      }
   }
}

export class TestPlugin extends Plugin {
   mutator = new MutatorSystem();
   multi = new MultiMutatorSystem();

   async build() {
      await this.scheduler.system_add(Schedule.FixedUpdate, this.mutator);
      await this.scheduler.system_add(Schedule.FixedUpdate, this.multi);

      return true;
   }
}

export async function make_test(storage_backend: IWorldStorageBackend) {
   describe('shadow history', () => {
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

         await world.initialize();
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('should capture reactive mutations at the end of the frame', async () => {
         plugin.multi.run_if(() => false);
         plugin.mutator.run_if(() => true);
         world.master_scheduler.dirty_schedules.add(Schedule.FixedUpdate);

         world.history.configure_component(Position, 10);

         const e = await world.entity_spawn_direct({
            components: [[Position, { x: 0 }]]
         });

         await world.tick();

         const accessor = world.history.get_accessor(Position)!;
         const history1: { tick: number, gvid: number, data: Position; }[] = [];

         accessor.each(e, (tick, gvid, data) => history1.push({ tick, gvid, data }));

         expect(history1.length).to_be(1);
         expect(history1[0]!.data.x).to_be(1);
         expect(history1[0]!.tick).to_be(1);

         await world.tick();

         const history2: { tick: number, gvid: number, data: Position; }[] = [];
         accessor.each(e, (tick, gvid, data) => history2.push({ tick, gvid, data }));

         expect(history2.length).to_be(2);
         expect(history2[0]!.data.x).to_be(2);
         expect(history2[0]!.tick).to_be(2);
      });

      it('should only store one snapshot per tick even with multiple mutations', async () => {
         plugin.mutator.run_if(() => false);
         plugin.multi.run_if(() => true);
         world.master_scheduler.dirty_schedules.add(Schedule.FixedUpdate);

         world.history.configure_component(Position, 10);

         const e = await world.entity_spawn_direct({
            components: [
               [Position, { x: 0 }]
            ]
         });

         await world.tick();

         const accessor = world.history.get_accessor(Position)!;
         const history: { tick: number, gvid: number, data: Position; }[] = [];

         accessor.each(e, (tick, gvid, data) => history.push({ tick, gvid, data }));

         expect(history.length).to_be(1, 'should have 1 entry for this tick');
         expect(history[0]!.data.x).to_be(2, 'should capture final state');
         expect(history[0]!.tick).to_be(1);
      });

      it('should support time travel with get via accessor', async () => {
         plugin.mutator.run_if(() => true);
         plugin.multi.run_if(() => false);
         world.master_scheduler.dirty_schedules.add(Schedule.FixedUpdate);

         world.history.configure_component(Position, 10);

         const e = await world.entity_spawn_direct({
            components: [
               [Position, { x: 0 }]
            ]
         });

         await world.tick(); // x = 1
         await world.tick(); // x = 2
         await world.tick(); // x = 3

         const accessor = world.history.get_accessor(Position)!;

         const snap1 = accessor.get(e, 1);
         expect(snap1?.x).to_be(1, 'tick 1 state');

         const snap2 = accessor.get(e, 2);
         expect(snap2?.x).to_be(2, 'tick 2 state');

         const snapFuture = accessor.get(e, 999);
         expect(snapFuture?.x).to_be(3, 'future tick returns latest');
      });

      it('should respect history depth rolling buffer', async () => {
         plugin.mutator.run_if(() => true);
         plugin.multi.run_if(() => false);
         world.master_scheduler.dirty_schedules.add(Schedule.FixedUpdate);
         world.history.configure_component(Position, 3);

         const e = await world.entity_spawn_direct({
            components: [
               [Position, { x: 0 }]
            ]
         });

         await world.tick(); // x = 1 
         await world.tick(); // x = 2
         await world.tick(); // x = 3

         const accessor = world.history.get_accessor(Position)!;
         const history: { tick: number, gvid: number, data: Position; }[] = [];

         accessor.each(e, (tick, gvid, data) => history.push({ tick, gvid, data }));

         expect(history.length).to_be(3);
         expect(history[0]!.data.x).to_be(3);
         expect(history[1]!.data.x).to_be(2);
         expect(history[2]!.data.x).to_be(1);

         await world.tick(); // x = 4

         const history_full: { tick: number, gvid: number, data: Position; }[] = [];
         accessor.each(e, (tick, gvid, data) => history_full.push({ tick, gvid, data }));

         expect(history_full.length).to_be(3);
         expect(history_full[0]!.data.x).to_be(4);
         expect(history_full[2]!.data.x).to_be(2);

         const pruned = accessor.get(e, 1);
         expect(pruned).to_be_undefined('tick 1 should be pruned');
      });

      it('should capture structural changes via hooks', async () => {
         plugin.mutator.run_if(() => false);
         plugin.multi.run_if(() => false);
         world.master_scheduler.dirty_schedules.add(Schedule.FixedUpdate);

         world.history.configure_component(Position, 5);

         const e = await world.entity_create_direct();

         await world.component_add_multiple_direct(e, [[Position, { x: 100 }]]);
         await world.tick();

         const accessor = world.history.get_accessor(Position)!;
         const history1: { tick: number, gvid: number, data: Position; }[] = [];

         accessor.each(e, (tick, gvid, data) => history1.push({ tick, gvid, data }));

         expect(history1.length).to_be(1, 'capture on add/end of frame');
         expect(history1[0]!.data.x).to_be(100);

         const r_tick = world.storage.get(ResourceWorldTick)!;
         r_tick.data++;

         await world.component_remove_multiple_direct(e, [Position]);
         await world.tick();

         const history2: { tick: number, gvid: number, data: Position; }[] = [];
         accessor.each(e, (tick, gvid, data) => history2.push({ tick, gvid, data }));

         expect(history2.length).to_be(2);
         expect(history2[0]!.data.x).to_be(100, 'captured state before death');
      });
   });
}