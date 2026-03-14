'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/benchmarks/src/history/history.bench.ts
 */

import { run, bench, group } from 'mitata';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, f64 } from '@eldritch-engine/type-utils/guerrero/markers';

import { World } from '@eldritch-engine/ecs-core/world';
import { WorldStorageBackendArchetype } from '@eldritch-engine/ecs-storage-backend-archetype/index';

import { Component } from '@eldritch-engine/ecs-core/types/component';
import { TickGroup } from '@eldritch-engine/ecs-core/types/schedule';
import type { EntityId } from '@eldritch-engine/ecs-core/types/entity';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';
import { ResourceWorldTick } from '@eldritch-engine/ecs-core/ecs/resources/core';
import { ALL_COMPONENTS } from '@eldritch-engine/ecs-core/registries';

@Reflectable()
export class Position extends Component {
   x: t<f64> = 0;
   y: t<f64> = 0;
}

// required specifically just in the benchmark files lol
ALL_COMPONENTS.push(Position);

async function setup_world(history_depth: number, entity_count: number) {
   const world = new World({
      storage_backend: new WorldStorageBackendArchetype(),
      logger_options: {
         log_level: 2
      }
   });

   await world.add_plugins([
      new DefaultPlugins()
   ]);

   await world.initialize();

   world.history.configure_component(Position, history_depth);

   const entities: EntityId[] = [];

   for (let i = 0; i < entity_count; i++) {
      const e = await world.entity_spawn_direct({
         components: [
            [Position, { x: i, y: i }]
         ]
      });

      entities.push(e);
   }

   return {
      world,
      entities
   };
}

async function main() {
   const ENTITY_COUNT = 10_000;
   const HISTORY_DEPTH = 64;

   console.info('setting up baseline world (no history)...');
   const baseline = await setup_world(0, ENTITY_COUNT);

   console.info(`setting up history world (depth ${HISTORY_DEPTH})...`);
   const history = await setup_world(HISTORY_DEPTH, ENTITY_COUNT);

   for (let i = 0; i < HISTORY_DEPTH + 10; i++) {
      for (const e of history.entities) {
         history.world.component_get(e, Position)!.x += 1;
      }

      await history.world.tick(TickGroup.Fixed);
   }

   group(`overhead (${ENTITY_COUNT} entities, mutation per tick)`, () => {
      bench('baseline (no history)', async () => {
         for (const e of baseline.entities) {
            baseline.world.component_get(e, Position)!.x += 0.001;
         }

         await baseline.world.tick(TickGroup.Fixed);
      });

      bench(`history enabled (depth ${HISTORY_DEPTH})`, async () => {
         for (const e of history.entities) {
            history.world.component_get(e, Position)!.x += 0.001;
         }

         await history.world.tick(TickGroup.Fixed);
      });
   });

   const target_entity = history.entities[0]!;
   const accessor = history.world.history.get_accessor(Position)!;
   const current_tick = history.world.storage.get(ResourceWorldTick)!.data;
   const target_tick = current_tick - (HISTORY_DEPTH / 2);

   group('random access (single entity)', () => {
      bench('world.component_get (current state)', () => {
         return history.world.component_get(target_entity, Position);
      });

      bench('accessor.get (past state)', () => {
         return accessor.get(target_entity, target_tick);
      });
   });

   group(`history iteration (single entity, depth ${HISTORY_DEPTH})`, () => {
      bench('accessor.each (sum x)', () => {
         let sum = 0;

         accessor.each(target_entity, (tick, gvid, data) => {
            sum += data.x;
         });

         return sum;
      });
   });

   await run();
}

await main();