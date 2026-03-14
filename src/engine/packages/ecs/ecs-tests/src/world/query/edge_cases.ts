'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/query/edge_cases.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { Component } from '@eldritch-engine/ecs-core/types/component';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class A extends Component { }

@Reflectable()
export class B extends Component { }

export async function make_test(storage_backend: IWorldStorageBackend) {
   describe('query edge cases', () => {
      let world: World;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 5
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

      it('should return empty when filtering With<A> AND Without<A>', async () => {
         await world.entity_spawn_direct({ components: [[A, {}]] });

         let count = 0;

         for (const _ of world.entity_view({ with: [A], without: [A] })) {
            count++;
         }

         expect(count).to_be(0, 'contradictory filter should match nothing');
      });

      it('should handle duplicate component requests in view', async () => {
         await world.entity_spawn_direct({ components: [[A, {}]] });

         for (const [, [a1, a2]] of world.component_view([A, A])) {
            expect(a1).to_be_instance_of(A);
            expect(a2).to_be_instance_of(A);
            expect(a1!.z_$byte_offset).to_be(a2!.z_$byte_offset, 'should point to the same memory offset'); // aos ftw
         }
      });

      it('should handle "With" filters that overlap with the main component list', async () => {
         await world.entity_spawn_direct({ components: [[A, {}]] });

         let count = 0;

         for (const _ of world.component_view([A], { with: [A] })) {
            count++;
         }

         expect(count).to_be(1);
      });
   });
}