'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/query/reactivity_mutation.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, f32 } from '@eldritch-engine/type-utils/guerrero/markers';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { Component } from '@eldritch-engine/ecs-core/types/component';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import type { Query, Mutated } from '@eldritch-engine/ecs-core/types/markers';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class ComponentPosition2D extends Component {
   x: t<f32> = 0;
   y: t<f32> = 0;
}

export class MutationTrackerSystem extends System {
   override order = 10;

   mutated_count = 0;

   async update(
      query: Query<[ComponentPosition2D], [Mutated<ComponentPosition2D>]>
   ) {
      this.mutated_count = 0;

      for (const _ of query) {
         this.mutated_count++;
      }
   }
}

export class SetterSystem extends System {
   override order = 0;

   async update(
      query: Query<[ComponentPosition2D]>
   ) {
      for (const [, [pos]] of query) {
         pos.x += 1;
      }
   }
}

export class NoChangeSystem extends System {
   override order = 0;

   async update(
      query: Query<[ComponentPosition2D]>
   ) {
      for (const [, [pos]] of query) {
         const _ = pos.x;
      }
   }
}

export class TestMutationPlugin extends Plugin {
   tracker = new MutationTrackerSystem();
   setter = new SetterSystem();
   reader = new NoChangeSystem();

   async build() {
      await this.scheduler.system_add_multiple([
         [Schedule.FixedUpdate, this.setter],
         [Schedule.FixedUpdate, this.reader],
         [Schedule.FixedUpdate, this.tracker]
      ]);

      return true;
   }
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('reactive mutation tracking', () => {
      let world: World;

      let plugin: TestMutationPlugin;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 2
            }
         });

         plugin = new TestMutationPlugin();
         plugin.tracker.mutated_count = 0;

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

      it('should trigger Mutated when a property is assigned', async () => {
         const e = await world.entity_spawn_direct({
            components: [
               [ComponentPosition2D, { x: 0 }]
            ]
         });

         await world.update(Schedule.FixedLastUpdateFlush);

         plugin.setter.run_if(() => true);
         plugin.reader.run_if(() => false);
         world.master_scheduler.dirty_schedules.add(Schedule.FixedUpdate);

         await world.tick(Schedule.FixedUpdate);

         expect(plugin.tracker.mutated_count).to_be(1, 'setter modified x, should be mutated');
         const pos = world.component_get(e, ComponentPosition2D);
         expect(pos?.x).to_be(1);
      });

      it('should NOT trigger Mutated when component is read but not written', async () => {
         const e = await world.entity_spawn_direct({
            components: [
               [ComponentPosition2D, { x: 0 }]
            ]
         });

         await world.update(Schedule.FixedLastUpdateFlush);

         plugin.setter.run_if(() => false);
         plugin.reader.run_if(() => true);
         world.master_scheduler.dirty_schedules.add(Schedule.FixedUpdate);

         await world.tick(Schedule.FixedUpdate);

         expect(plugin.tracker.mutated_count).to_be(0, 'reader only accessed property, should not mutate');
      });

      it('should trigger Mutated when component is overwritten (add existing)', async () => {
         const e = await world.entity_spawn_direct({
            components: [
               [ComponentPosition2D, { x: 0 }]
            ]
         });

         await world.update(Schedule.FixedLastUpdateFlush);

         await world.component_add_multiple_direct(e, [[ComponentPosition2D, { x: 10 }]]);

         plugin.setter.run_if(() => false);
         plugin.reader.run_if(() => false);
         world.master_scheduler.dirty_schedules.add(Schedule.FixedUpdate);

         await world.tick(Schedule.FixedUpdate);

         expect(plugin.tracker.mutated_count).to_be(1, 'overwrite should trigger mutation');
         const pos = world.component_get(e, ComponentPosition2D);
         expect(pos?.x).to_be(10);
      });
   });
}