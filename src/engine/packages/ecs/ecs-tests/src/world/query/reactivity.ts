'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/query/reactivity.ts
 */


import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { World } from '@eldritch-engine/ecs-core/world';

import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';

import type { Query, Added, Mutated, Removed, With } from '@eldritch-engine/ecs-core/types/markers';

import { ComponentTag } from '@eldritch-engine/ecs-core/ecs/components/collaring/tag';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class CompA extends ComponentTag {
}

@Reflectable()
export class CompB extends ComponentTag {
}

@Reflectable()
export class CompC extends ComponentTag {
}

export class ReactiveSystem extends System {
   added_count = 0;
   mutated_count = 0;
   removed_count = 0;
   complex_count = 0;

   update_added(q: Query<CompA, [Added<CompA>]>) {
      this.added_count = 0;

      for (const _ of q) {
         this.added_count++;
      }
   }

   update_mutated(q: Query<CompA, [Mutated<CompA>]>) {
      this.mutated_count = 0;

      for (const _ of q) {
         this.mutated_count++;
      }
   }

   update_removed(q: Query<[], [Removed<CompA>]>) {
      this.removed_count = 0;

      for (const _ of q) {
         this.removed_count++;
      }
   }

   update_complex(q: Query<[CompA, CompB], [With<CompC>, Added<CompA>, Added<CompB>]>) {
      this.complex_count = 0;

      for (const _ of q) {
         this.complex_count++;
      }
   }

   async update(
      q1: Query<CompA, [Added<CompA>]>,
      q2: Query<CompA, [Mutated<CompA>]>,
      q3: Query<[], [Removed<CompA>]>,
      q4: Query<[CompA, CompB], [With<CompC>, Added<CompA>, Added<CompB>]>
   ) {
      this.update_added(q1);
      this.update_mutated(q2);
      this.update_removed(q3);
      this.update_complex(q4);
   }
}

export class TestReactivePlugin extends Plugin {
   system = new ReactiveSystem();

   async build() {
      await this.scheduler.system_add(Schedule.FixedUpdate, this.system);

      return true;
   }
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('reactive queries', () => {
      let world: World;
      let plugin: TestReactivePlugin;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 2
            }
         });

         plugin = new TestReactivePlugin();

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

      describe('Added<T>', () => {
         it('should detect newly added components', async () => {
            await world.entity_spawn_direct({ components: [[CompA, {}]] });
            await world.tick();

            expect(plugin.system.added_count).to_be(1, 'should find one entity that just added CompA');
         });

         it('should NOT detect components added in previous ticks', async () => {
            await world.entity_spawn_direct({ components: [[CompA, {}]] });
            await world.tick();

            await world.tick();
            expect(plugin.system.added_count).to_be(0, 'should be cleared in next tick');
         });
      });

      describe('Mutated<T>', () => {
         it('should detect component modification via re-addition/overwrite', async () => {
            const entity = await world.entity_spawn_direct({ components: [[CompA, {}]] });
            await world.tick();

            await world.component_add_multiple_direct(entity, [[CompA, {}]]);
            await world.tick();

            expect(plugin.system.mutated_count).to_be(1, 'should find one entity that mutated CompA');
         });
      });

      describe('Removed<T>', () => {
         it('should detect when a component is removed from an entity', async () => {
            const entity = await world.entity_spawn_direct({ components: [[CompA, {}]] });
            await world.tick();

            await world.component_remove_multiple_direct(entity, [CompA]);
            await world.tick();

            expect(plugin.system.removed_count).to_be(1, 'should detect removal');
         });

         it('should NOT detect removal if entity is deleted', async () => {
            const entity = await world.entity_spawn_direct({ components: [[CompA, {}]] });
            await world.tick();

            await world.entity_delete_direct(entity);
            await world.tick();

            expect(plugin.system.removed_count).to_be(0, 'deletion implies removal but is not tracked by Removed<T>');
         });

         it('should clear removed state in the next tick', async () => {
            const entity = await world.entity_spawn_direct({ components: [[CompA, {}]] });
            await world.tick();

            await world.component_remove_multiple_direct(entity, [CompA]);
            await world.tick();

            await world.tick();
            expect(plugin.system.removed_count).to_be(0, 'state cleared');
         });
      });

      describe('complex intersections', () => {
         it('should handle structural + multiple reactive filters (Added A & Added B & has C)', async () => {
            await world.entity_spawn_direct({
               components: [
                  [CompA, {}],
                  [CompB, {}],
                  [CompC, {}]
               ]
            });

            await world.entity_spawn_direct({
               components: [
                  [CompA, {}],
                  [CompC, {}]
               ]
            });

            await world.tick();

            expect(plugin.system.complex_count).to_be(1, 'only entity with A, B, C where A and B were added should match');
         });

         it('should intersect with structural With filters correctly', async () => {
            await world.entity_spawn_direct({ components: [[CompA, {}]] });

            await world.tick();

            expect(plugin.system.added_count).to_be(1);
            expect(plugin.system.complex_count).to_be(0, 'should be filtered out by lack of CompC');
         });
      });
   });
}