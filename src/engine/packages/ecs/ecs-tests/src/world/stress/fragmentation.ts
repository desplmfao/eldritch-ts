'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/stress/fragmentation.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { Component, type ComponentDefinition } from '@eldritch-engine/ecs-core/types/component';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class T0 extends Component { }

@Reflectable()
export class T1 extends Component { }

@Reflectable()
export class T2 extends Component { }

@Reflectable()
export class T3 extends Component { }

@Reflectable()
export class T4 extends Component { }

@Reflectable()
export class T5 extends Component { }

@Reflectable()
export class T6 extends Component { }

@Reflectable()
export class T7 extends Component { }

@Reflectable()
export class T8 extends Component { }

@Reflectable()
export class T9 extends Component { }

@Reflectable()
export class T10 extends Component { }

@Reflectable()
export class T11 extends Component { }

const TAGS = [T0, T1, T2, T3, T4, T5, T6, T7, T8, T9, T10, T11];
const ENTITY_COUNT = 2000;

export async function make_test(storage_backend: IWorldStorageBackend) {
   describe('stress: high fragmentation', () => {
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

      it('should handle 2000 entities with mostly unique archetypes', async () => {
         const created_ids = [];

         console.log(`   -> spawning ${ENTITY_COUNT} fragmented entities...`);

         const start_time = performance.now();

         for (let i = 0; i < ENTITY_COUNT; i++) {
            const components = [];

            for (let bit = 0; bit < TAGS.length; bit++) {
               if ((i >> bit) & 1) {
                  components.push([TAGS[bit]!, {}]);
               }
            }

            if (components.length === 0) {
               components.push([T0, {}]);
            }

            const id = await world.entity_spawn_direct({ components: components as ComponentDefinition<T0>[] });

            created_ids.push(id);
         }

         const spawn_time = performance.now() - start_time;
         console.log(`   -> spawn complete in ${spawn_time.toFixed(2)}ms`);

         const query_start = performance.now();

         let t0_count = 0;
         let t5_count = 0;

         for (const _ of world.component_view([T0])) {
            t0_count++;
         }

         for (const _ of world.component_view([T5])) {
            t5_count++;
         }

         const query_time = performance.now() - query_start;
         console.log(`   -> query complete in ${query_time.toFixed(2)}ms. T0: ${t0_count}, T5: ${t5_count}`);

         const delete_start = performance.now();

         await world.entity_delete_multiple_direct(created_ids);

         const delete_time = performance.now() - delete_start;

         console.log(`   -> delete complete in ${delete_time.toFixed(2)}ms`);

         expect(t0_count).to_be_greater_than(900);
         expect(t5_count).to_be_greater_than(0);

         let remaining = 0;

         for (const _ of world.entity_view()) {
            remaining++;
         }

         expect(remaining).to_be(0, 'world should be empty');
      });
   });
}