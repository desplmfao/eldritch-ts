'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/benchmarks/src/queries/reactive.bench.ts
 */

import { run, bench, group } from 'mitata';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, f64 } from '@eldritch-engine/type-utils/guerrero/markers';

import { World } from '@eldritch-engine/ecs-core/world';
import { WorldStorageBackendArchetype } from '@eldritch-engine/ecs-storage-backend-archetype/index';

import { Component } from '@eldritch-engine/ecs-core/types/component';
import type { EntityId } from '@eldritch-engine/ecs-core/types/entity';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class Position extends Component {
   x: t<f64> = 0;
   y: t<f64> = 0;
}

async function main() {
   const world = new World({
      storage_backend: new WorldStorageBackendArchetype(),
      logger_options: {
         log_level: 5
      }
   });

   await world.add_plugins([
      new DefaultPlugins()
   ]);

   await world.initialize();
   await world.prewarm_queries();

   const ENTITY_COUNT = 100_000;
   const MUTATED_COUNT = 100_000;

   console.info(`setup: spawning ${ENTITY_COUNT} entities...`);

   const entities: EntityId[] = [];

   for (let i = 0; i < ENTITY_COUNT; i++) {
      const e = await world.entity_spawn_direct({
         components: [
            [Position, { x: i, y: i }]
         ]
      });

      entities.push(e);
   }

   console.info(`setup: mutating ${MUTATED_COUNT} entities...`);

   for (let i = 0; i < MUTATED_COUNT; i++) {
      await world.component_add_multiple_direct(entities[i]!, [[Position, { x: i * 2, y: i }]]);
   }

   group('reactive queries', () => {
      bench('standard view (100k)', () => {
         let count = 0;

         const view = world.component_view([Position]);

         for (const _ of view) {
            count++;
         }

         return count;
      });

      bench('standard view (100k) - MUTATION', () => {
         let count = 0;

         const view = world.component_view<[typeof Position]>([Position]);

         for (const [_e, [pos]] of view) {
            pos.x += 1;

            count++;
         }

         return count;
      });

      bench('standard each (100k)', () => {
         let count = 0;

         world.component_each(
            [Position],
            () => {
               count++;
            }
         );

         return count;
      });

      bench('standard each (100k) - MUTATION', () => {
         let count = 0;

         world.component_each<[typeof Position]>(
            [Position],
            (_e, pos) => {
               pos.x += 1;

               count++;
            }
         );

         return count;
      });

      bench('reactive view: mutated (100k)', () => {
         let count = 0;

         const view = world.component_view([Position], { mutated: [Position] });

         for (const _ of view) {
            count++;
         }

         return count;
      });

      bench('reactive each: mutated (100k)', () => {
         let count = 0;

         world.component_each(
            [Position],
            () => {
               count++;
            },
            { mutated: [Position] }
         );

         return count;
      });

      bench('reactive view: added (100k)', () => {
         let count = 0;

         const view = world.component_view([Position], { added: [Position] });

         for (const _ of view) {
            count++;
         }

         return count;
      });

      bench('reactive each: added (100k)', () => {
         let count = 0;

         world.component_each(
            [Position],
            () => {
               count++;
            },
            { added: [Position] }
         );

         return count;
      });
   });

   await run();
}

await main();