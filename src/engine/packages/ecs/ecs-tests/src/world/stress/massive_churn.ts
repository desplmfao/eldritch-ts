'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/stress/massive_churn.ts
 */

import { describe, it, before_each, after_each } from '@eldritch-engine/test/index';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, str, u32 } from '@eldritch-engine/type-utils/guerrero/markers';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { Component } from '@eldritch-engine/ecs-core/types/component';
import { entity_generation, entity_index, type EntityId } from '@eldritch-engine/ecs-core/types/entity';

import { ComponentTag } from '@eldritch-engine/ecs-core/ecs/components/collaring/tag';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import { shuffle } from '@eldritch-engine/utils/std/array';

@Reflectable()
export class DataComp extends Component {
   id: t<u32> = 0;
   payload: t<str> = '';
}

@Reflectable()
export class TagA extends ComponentTag { }

@Reflectable()
export class TagB extends ComponentTag { }

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('massive churn & generation integrity', () => {
      let world: World;
      let active_entities: Map<EntityId, number> = new Map();
      let next_data_id = 1;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 4
            }
         });

         await world.add_plugins([
            new DefaultPlugins()
         ]);

         await world.initialize();

         active_entities.clear();
         next_data_id = 1;
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('should maintain strict consistency through 150 cycles of spawn/delete/mutate', async () => {
         const CYCLES = 150;
         const BATCH_SIZE = 100;

         for (let cycle = 0; cycle < CYCLES; cycle++) {
            for (let i = 0; i < BATCH_SIZE; i++) {
               const data_id = next_data_id++;

               const e = await world.entity_spawn_direct({
                  components: [
                     [DataComp, { id: data_id, payload: `gen_${cycle}` }],
                     (Math.random() > 0.5 ? [TagA, {}] : [TagB, {}])
                  ]
               });

               active_entities.set(e, data_id);
            }

            const all_ids = Array.from(active_entities.keys());
            shuffle(all_ids);

            const delete_count = Math.floor(all_ids.length * 0.3);
            const to_delete = all_ids.slice(0, delete_count);

            await world.entity_delete_multiple_direct(to_delete);

            for (const id of to_delete) {
               active_entities.delete(id);
            }

            let found_count = 0;
            const observed_ids = new Set<EntityId>();

            for (const [id, [data]] of world.component_view<[typeof DataComp]>([DataComp])) {
               found_count++;

               observed_ids.add(id);

               if (!active_entities.has(id)) {
                  throw new Error(`cycle ${cycle}: found entity ${id} (idx: ${entity_index(id)}, gen: ${entity_generation(id)}) in view, but it should have been deleted!`);
               }

               const expected_data_id = active_entities.get(id);

               if (data.id !== expected_data_id) {
                  throw new Error(`cycle ${cycle}: data mismatch for entity ${id}. expected data_id ${expected_data_id}, got ${data.id}. payload: ${data.payload}`);
               }

               if (!world.entity_is_alive(id)) {
                  throw new Error(`cycle ${cycle}: query returned entity ${id}, but allocator says it is dead`);
               }
            }

            if (found_count !== active_entities.size) {
               throw new Error(`cycle ${cycle}: entity count mismatch. expected ${active_entities.size}, found ${found_count}`);
            }

            let view_count = 0;

            for (const id of world.entity_view()) {
               view_count++;

               if (!active_entities.has(id)) {
                  if (!world.entity_is_alive(id)) {
                     throw new Error(`cycle ${cycle}: entity_view returned dead entity ${id}`);
                  }
               }
            }
         }
      });
   });
}