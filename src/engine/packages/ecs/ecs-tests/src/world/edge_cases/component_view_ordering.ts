'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/edge_cases/component_view_ordering.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, str } from '@eldritch-engine/type-utils/guerrero/markers';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import { Component } from '@eldritch-engine/ecs-core/types/component';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class CompA extends Component {
   value: t<str> = 'A';
}

@Reflectable()
export class CompB extends Component {
   value: t<str> = 'B';
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('component view ordering', () => {
      let world: World;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 2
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

      it('should return components in the EXACT order requested (A, B)', async () => {
         await world.entity_spawn_direct({
            components: [
               [CompA, { value: 'A' }],
               [CompB, { value: 'B' }]
            ]
         });

         let count = 0;

         for (const [, [a, b]] of world.component_view<[typeof CompA, typeof CompB]>([CompA, CompB])) {
            count++;

            expect(a).to_be_instance_of(CompA, 'first element should be CompA');
            expect(b).to_be_instance_of(CompB, 'second element should be CompB');

            expect(a.value).to_be('A');
            expect(b.value).to_be('B');
         }

         expect(count).to_be(1);
      });

      it('should return components in the EXACT order requested (B, A)', async () => {
         await world.entity_spawn_direct({
            components: [
               [CompA, { value: 'A' }],
               [CompB, { value: 'B' }]
            ]
         });

         let count = 0;

         for (const [, [b, a]] of world.component_view<[typeof CompB, typeof CompA]>([CompB, CompA])) {
            count++;

            expect(b).to_be_instance_of(CompB, 'first element should be CompB (requested order)');
            expect(a).to_be_instance_of(CompA, 'second element should be CompA (requested order)');

            expect(b.value).to_be('B');
            expect(a.value).to_be('A');
         }

         expect(count).to_be(1);
      });

      it('should not mutate the input array passed to component_view', async () => {
         const requested_order = [CompB, CompA];
         const original_order = [...requested_order];

         const _iter = world.component_view<[typeof CompB, typeof CompA]>(requested_order);

         expect(requested_order).to_equal(original_order, 'input array should NOT be mutated by the backend');
      });
   });
}