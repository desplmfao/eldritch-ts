'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/stress/steady_state.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, f32 } from '@eldritch-engine/type-utils/guerrero/markers';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import { Component } from '@eldritch-engine/ecs-core/types/component';
import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class Pos extends Component {
   x: t<f32> = 0;
   y: t<f32> = 0;
}

@Reflectable()
export class Vel extends Component {
   dx: t<f32> = 0;
   dy: t<f32> = 0;
}

@Reflectable()
export class Health extends Component {
   current: t<f32> = 100;
   max: t<f32> = 100;
}

@Reflectable()
export class Tag extends Component { }

export async function make_test(storage_backend: IWorldStorageBackend) {
   describe('stress: steady state (same archetype)', () => {
      let world: World;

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
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('should handle 2,000 entities (baseline comparison)', async () => {
         const COUNT = 2_000;
         const created_ids = [];

         const warmup = await world.entity_spawn_direct({
            components: [
               [Pos, {}],
               [Vel, {}],
               [Health, {}],
               [Tag, {}]
            ]
         });

         await world.entity_delete_direct(warmup);

         console.log(`   -> spawning ${COUNT} identical entities...`);

         const start_spawn = performance.now();

         for (let i = 0; i < COUNT; i++) {
            const id = await world.entity_spawn_direct({
               components: [
                  [Pos, { x: 10, y: 20 }],
                  [Vel, { dx: 1, dy: 1 }],
                  [Health, {}],
                  [Tag, {}]
               ]
            });

            created_ids.push(id);
         }

         const end_spawn = performance.now();
         console.log(`   -> spawn complete in ${(end_spawn - start_spawn).toFixed(2)}ms`);

         expect(created_ids.length).to_be(COUNT);

         const start_delete = performance.now();
         await world.entity_delete_multiple_direct(created_ids);
         const end_delete = performance.now();

         console.log(`   -> delete complete in ${(end_delete - start_delete).toFixed(2)}ms`);

         let remaining = 0;

         for (const _ of world.entity_view()) {
            remaining++;
         }

         expect(remaining).to_be(0);
      });

      it('should handle 100,000 entities', async () => {
         const COUNT = 100_000;
         const created_ids = [];

         const warmup = await world.entity_spawn_direct({
            components: [
               [Pos, {}],
               [Vel, {}],
               [Health, {}],
               [Tag, {}]
            ]
         });

         await world.entity_delete_direct(warmup);

         console.log(`   -> spawning ${COUNT} identical entities...`);
         const start_spawn = performance.now();

         for (let i = 0; i < COUNT; i++) {
            const id = await world.entity_spawn_direct({
               components: [
                  [Pos, { x: i, y: i }],
                  [Vel, { dx: 1, dy: 1 }],
                  [Health, {}],
                  [Tag, {}]
               ]
            });
            created_ids.push(id);
         }

         const end_spawn = performance.now();
         console.log(`   -> spawn complete in ${(end_spawn - start_spawn).toFixed(2)}ms`);

         const start_query = performance.now();
         let checksum = 0;

         for (const [, [p]] of world.component_view<[typeof Pos]>([Pos])) {
            checksum += p.x;
         }

         const end_query = performance.now();
         console.log(`   -> query iter complete in ${(end_query - start_query).toFixed(2)}ms (checksum: ${checksum})`);

         const start_delete = performance.now();
         await world.entity_delete_multiple_direct(created_ids);
         const end_delete = performance.now();

         console.log(`   -> delete complete in ${(end_delete - start_delete).toFixed(2)}ms`);

         let remaining = 0;

         for (const _ of world.entity_view()) {
            remaining++;
         }

         expect(remaining).to_be(0);
      });
   });
}