'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/benchmarks/src/queries/real_world.bench.ts
 */

import { run, bench, group } from 'mitata';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, f64 } from '@eldritch-engine/type-utils/guerrero/markers';

import { World } from '@eldritch-engine/ecs-core/world';
import { WorldStorageBackendArchetype } from '@eldritch-engine/ecs-storage-backend-archetype/index';

import { ResourceReactiveRegistry } from '@eldritch-engine/ecs-core/ecs/resources/reactivity';

import { Component } from '@eldritch-engine/ecs-core/types/component';
import type { EntityId } from '@eldritch-engine/ecs-core/types/entity';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class Position extends Component {
   x: t<f64> = 0;
   y: t<f64> = 0;
}

@Reflectable()
export class Velocity extends Component {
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

   const TOTAL_ENTITIES = 100_000;
   const ACTIVE_ENTITIES = 15_000;
   const NEW_ENTITIES = 1_000;
   const BASE_ENTITIES = TOTAL_ENTITIES - NEW_ENTITIES;

   console.info(`setup: spawning ${BASE_ENTITIES} base entities...`);

   const entities: EntityId[] = [];

   for (let i = 0; i < BASE_ENTITIES; i++) {
      const e = await world.entity_spawn_direct({
         components: [
            [Position, { x: i, y: i }],
            [Velocity, { x: 1, y: 1 }]
         ]
      });

      entities.push(e);
   }

   const r_reactivity = world.storage.get(ResourceReactiveRegistry)!;

   for (const bitset of r_reactivity.components_added.values()) {
      bitset.clear();
   }

   for (const bitset of r_reactivity.components_mutated.values()) {
      bitset.clear();
   }

   console.info(`setup: simulating frame activity...`);

   for (let i = 0; i < ACTIVE_ENTITIES; i++) {
      const e = entities[i]!;

      await world.component_add_multiple_direct(
         e,
         [
            [Position, { x: i * 2, y: i * 2 }]
         ]
      );
   }

   for (let i = 0; i < NEW_ENTITIES; i++) {
      await world.entity_spawn_direct({
         components: [
            [Position, { x: 0, y: 0 }],
            [Velocity, { x: 10, y: 10 }]
         ]
      });
   }

   console.info('setup complete. running benchmarks...');

   group(`real-world query (${TOTAL_ENTITIES} total)`, () => {
      bench('component each (iterate all 100k)', () => {
         let count = 0;

         world.component_each(
            [Position, Velocity],
            (e, pos, vel) => {
               count++;
            }
         );

         return count;
      });

      bench(`reactive component each: mutated (${ACTIVE_ENTITIES} moving)`, () => {
         let count = 0;

         world.component_each(
            [Position, Velocity],
            (e, pos, vel) => {
               count++;
            },
            { mutated: [Position] }
         );

         return count;
      });

      bench(`reactive component each: added (${NEW_ENTITIES} spawning)`, () => {
         let count = 0;

         world.component_each(
            [Position, Velocity],
            (e, pos, vel) => {
               count++;
            },
            { added: [Position] }
         );

         return count;
      });

      bench('entity each (iterate all 100k)', () => {
         let count = 0;

         world.entity_each(
            (e) => {
               count++;
            },
            { with: [Position, Velocity] }
         );

         return count;
      });

      bench(`reactive entity each: mutated (${ACTIVE_ENTITIES} moving)`, () => {
         let count = 0;

         world.entity_each(
            (e) => {
               count++;
            },
            { with: [Position, Velocity], mutated: [Position] }
         );

         return count;
      });

      bench(`reactive entity each: added (${NEW_ENTITIES} spawning)`, () => {
         let count = 0;

         world.entity_each(
            (e) => {
               count++;
            },
            { with: [Position, Velocity], added: [Position] }
         );

         return count;
      });
   });

   await run();
}

await main();