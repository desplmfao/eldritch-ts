'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/edge_cases/generation_recycling.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, str } from '@eldritch-engine/type-utils/guerrero/markers';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { entity_index, entity_generation, type EntityId } from '@eldritch-engine/ecs-core/types/entity';
import { Component } from '@eldritch-engine/ecs-core/types/component';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import type { Query, Added, Mutated } from '@eldritch-engine/ecs-core/types/markers';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';

@Reflectable()
export class CompA extends Component {
   value: t<str> = 'default';
}

export class ReactiveCheckSystem extends System {
   added_ids: EntityId[] = [];
   mutated_ids: EntityId[] = [];

   async update(
      added: Query<[], [Added<CompA>]>,
      mutated: Query<[], [Mutated<CompA>]>
   ) {
      this.added_ids = [];
      this.mutated_ids = [];

      for (const [id] of added) {
         this.added_ids.push(id);
      }

      for (const [id] of mutated) {
         this.mutated_ids.push(id);
      }
   }
}

export class TestPlugin extends Plugin {
   system = new ReactiveCheckSystem();

   async build() {
      await this.scheduler.system_add(Schedule.FixedUpdate, this.system);

      return true;
   }
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('entity generation recycling', () => {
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

      it('should correctly handle component data for reused entity indices (gen > 0)', async () => {
         const entity_a = await world.entity_spawn_direct({
            components: [
               [CompA, { value: 'A' }]
            ]
         });

         const idx_a = entity_index(entity_a);
         const gen_a = entity_generation(entity_a);

         await world.entity_delete_direct(entity_a);

         const entity_b = await world.entity_spawn_direct({
            components: [
               [CompA, { value: 'B' }]
            ]
         });

         const idx_b = entity_index(entity_b);
         const gen_b = entity_generation(entity_b);

         expect(idx_b).to_be(idx_a, 'index should be recycled');
         expect(gen_b).not.to_be(gen_a, 'generation should be incremented');

         const comp_b = world.component_get(entity_b, CompA);
         expect(comp_b).to_be_defined();
         expect(comp_b?.value).to_be('B', 'data should belong to new entity');

         let count = 0;
         let found_b = false;

         for (const [id, [comp]] of world.component_view<[typeof CompA]>([CompA])) {
            count++;

            if (id === entity_b) {
               found_b = true;

               expect(comp.value).to_be('B');
            }
         }

         expect(count).to_be(1, 'should only see B');
         expect(found_b).to_be(true, 'B should be in query');
      });

      it('should return correct EntityId with updated generation in Added<T> queries', async () => {
         const entity_a = await world.entity_spawn_direct({ components: [[CompA, { value: 'A' }]] });
         await world.tick(Schedule.FixedUpdate);

         await world.entity_delete_direct(entity_a);
         await world.update(Schedule.FixedUpdateFlush);

         const entity_b = await world.entity_spawn_direct({ components: [[CompA, { value: 'B' }]] });

         const idx_a = entity_index(entity_a);
         const idx_b = entity_index(entity_b);
         expect(idx_b).to_be(idx_a, 'index should be recycled for this test to be valid');
         expect(entity_b).not.to_be(entity_a, 'full ids should differ');

         await world.tick(Schedule.FixedUpdate);

         const added_ids = plugin.system.added_ids;
         expect(added_ids.length).to_be(1, 'should detect 1 added entity');

         const detected_id = added_ids[0]!;
         expect(detected_id).to_be(entity_b, 'reactive query should yield id with NEW generation');
         expect(entity_generation(detected_id)).to_be(entity_generation(entity_b), 'generations must match');
         expect(entity_generation(detected_id)).not.to_be(entity_generation(entity_a), 'should not have old generation');
      });

      it('should return correct EntityId with updated generation in Mutated<T> queries', async () => {
         const entity_a = await world.entity_spawn_direct({ components: [[CompA, { value: 'A' }]] });
         await world.tick(Schedule.FixedUpdate);
         await world.entity_delete_direct(entity_a);

         const entity_b = await world.entity_spawn_direct({ components: [[CompA, { value: 'B' }]] });
         await world.tick(Schedule.FixedUpdate);

         await world.component_add_multiple_direct(entity_b, [[CompA, { value: 'B_Mutated' }]]);

         await world.tick(Schedule.FixedUpdate);

         const mutated_ids = plugin.system.mutated_ids;
         expect(mutated_ids.length).to_be(1, 'should detect 1 mutated entity');
         expect(mutated_ids[0]).to_be(entity_b, 'mutated query should yield id with NEW generation');
      });

      it('should maintain archetype integrity when moving entities with reused indices', async () => {
         const e1 = await world.entity_spawn_direct({ components: [[CompA, { value: '1' }]] });
         const e2_temp = await world.entity_spawn_direct({ components: [[CompA, { value: '2-temp' }]] });
         const e3 = await world.entity_spawn_direct({ components: [[CompA, { value: '3' }]] });

         await world.entity_delete_direct(e2_temp);
         const e2_reused = await world.entity_spawn_direct({ components: [[CompA, { value: '2-reused' }]] });

         await world.component_add_multiple_direct(e2_reused, [[CompA, { value: '2-moved' }]]);

         let comp_view = world.component_get(e2_reused, CompA);
         expect(comp_view?.value).to_be('2-moved');

         const results: string[] = [];

         for (const [, [comp]] of world.component_view<[typeof CompA]>([CompA])) {
            results.push(comp.value);
         }

         expect(results).to_contain('1');
         expect(results).to_contain('3');
         expect(results).to_contain('2-moved');
         expect(results.length).to_be(3);
      });

      it('should not yield undefined components in query when swap-remove involves recycled id', async () => {
         const e1 = await world.entity_spawn_direct({ components: [[CompA, { value: '1' }]] });
         const e2 = await world.entity_spawn_direct({ components: [[CompA, { value: '2' }]] });
         const e3 = await world.entity_spawn_direct({ components: [[CompA, { value: '3' }]] });

         await world.entity_delete_direct(e2);
         const e2_new = await world.entity_spawn_direct({ components: [[CompA, { value: '2-new' }]] });

         await world.entity_delete_direct(e1);

         const pairs: [number, string][] = [];

         for (const [id, [comp]] of world.component_view<[typeof CompA]>([CompA])) {
            pairs.push([id, comp.value]);

            if (!comp) {
               throw new Error(`query yielded undefined component for entity ${id}`);
            }
         }

         expect(pairs.length).to_be(2);
         const values = pairs.map(p => p[1]);
         expect(values).to_contain('3');
         expect(values).to_contain('2-new');
      });
   });
}