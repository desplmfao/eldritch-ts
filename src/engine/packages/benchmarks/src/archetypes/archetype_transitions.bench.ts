'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/benchmarks/src/archetypes/archetype_transitions.bench.ts
 */

import { run, bench, group } from 'mitata';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, f32 } from '@eldritch-engine/type-utils/guerrero/markers';

import { World } from '@eldritch-engine/ecs-core/world';
import { WorldStorageBackendArchetype } from '@eldritch-engine/ecs-storage-backend-archetype/index';

import { Component, type ComponentDefinition } from '@eldritch-engine/ecs-core/types/component';
import type { EntityId } from '@eldritch-engine/ecs-core/types/entity';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class A extends Component {
   val: t<f32> = 0;
}

@Reflectable()
export class B extends Component {
   val: t<f32> = 0;
}

@Reflectable()
export class C extends Component {
   val: t<f32> = 0;
}

@Reflectable()
export class D extends Component {
   val: t<f32> = 0;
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

   const ENTITY_COUNT = 1_000;
   const entities: EntityId[] = [];

   const COMP_DEF_A: ComponentDefinition[] = [[A, {}]];
   const COMP_DEF_B: ComponentDefinition[] = [[B, {}]];
   const COMP_DEF_BCD: ComponentDefinition[] = [[B, {}], [C, {}], [D, {}]];

   const REMOVE_B = [B];
   const REMOVE_BCD = [B, C, D];

   console.info(`spawning ${ENTITY_COUNT} entities...`);

   for (let i = 0; i < ENTITY_COUNT; i++) {
      const e = await world.entity_spawn_direct({ components: COMP_DEF_A });

      entities.push(e);
   }

   async function warm_up() {
      console.info('warming up...');

      for (let i = 0; i < 50; i++) {
         for (const e of entities) {
            await world.component_add_multiple_direct(e, COMP_DEF_B);
         }

         for (const e of entities) {
            await world.component_remove_multiple_direct(e, REMOVE_B);
         }
      }

      console.info('warmup complete');
   }

   await warm_up();

   group(`archetype transitions (${ENTITY_COUNT} entities)`, () => {
      bench('cycle: A <-> AB', async () => {
         for (const e of entities) {
            await world.component_add_multiple_direct(e, COMP_DEF_B);
         }

         for (const e of entities) {
            await world.component_remove_multiple_direct(e, REMOVE_B);
         }
      });

      bench('cycle: A <-> ABCD', async () => {
         for (const e of entities) {
            await world.component_add_multiple_direct(e, COMP_DEF_BCD);
         }

         for (const e of entities) {
            await world.component_remove_multiple_direct(e, REMOVE_BCD);
         }
      });
   });

   await run();
}

await main();