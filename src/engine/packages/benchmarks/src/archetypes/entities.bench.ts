'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/benchmarks/src/archetypes/entities.bench.ts
 */

import { run, bench, group } from 'mitata';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, f64, u32 } from '@eldritch-engine/type-utils/guerrero/markers';

import { World } from '@eldritch-engine/ecs-core/world';
import { WorldStorageBackendArchetype } from '@eldritch-engine/ecs-storage-backend-archetype/index';

import { Component } from '@eldritch-engine/ecs-core/types/component';
import type { EntitySpawnDefinition } from '@eldritch-engine/ecs-core/types/entity';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class Position extends Component {
   x: t<f64> = 0;
   y: t<f64> = 0;
   z: t<f64> = 0;
}

@Reflectable()
export class Velocity extends Component {
   x: t<f64> = 0;
   y: t<f64> = 0;
   z: t<f64> = 0;
}

@Reflectable()
export class Health extends Component {
   value: t<u32> = 100;
   max: t<u32> = 100;
}

async function main() {
   const spawn_def: EntitySpawnDefinition = {
      components: [
         [Position, { x: 0, y: 0, z: 0 }],
         [Velocity, { x: 1, y: 0, z: 0 }],
         [Health, {}]
      ]
   };

   const comp_ctors = [Position, Velocity];

   group('ecs entity spawn', () => {
      bench('spawn 10,000 entities', async () => {
         const local_world = new World({
            storage_backend: new WorldStorageBackendArchetype(),
            logger_options: {
               log_level: 5
            }
         });

         await local_world.add_plugins([
            new DefaultPlugins()
         ]);

         await local_world.initialize();
         await local_world.prewarm_queries();

         for (let i = 0; i < 10_000; i++) {
            await local_world.entity_spawn_direct(spawn_def);
         }
      });
   });

   const query_world = new World({
      storage_backend: new WorldStorageBackendArchetype(),
      logger_options: {
         log_level: 5
      }
   });

   await query_world.add_plugins([
      new DefaultPlugins()
   ]);

   await query_world.initialize();

   console.info('seeding query world with 100,000 entities...');

   for (let i = 0; i < 100_000; i++) {
      await query_world.entity_spawn_direct(spawn_def);
   }

   group('ecs query iteration (100k entities)', () => {
      bench('component_each', () => {
         let count = 0;

         query_world.component_each<[typeof Position, typeof Velocity]>(
            comp_ctors,
            (_e, pos, vel) => {
               pos.x += vel.x;
               count++;
            }
         );

         return count;
      });

      bench('component_view', () => {
         let count = 0;

         const view = query_world.component_view<[typeof Position, typeof Velocity]>([Position, Velocity]);

         for (const [_e, [pos, vel]] of view) {
            pos.x += vel.x;

            count++;
         }

         return count;
      });
   });

   await run();
}

await main();