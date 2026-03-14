'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/stress/graph.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, u32 } from '@eldritch-engine/type-utils/guerrero/markers';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import { Component } from '@eldritch-engine/ecs-core/types/component';
import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class CompA extends Component {
   val: t<u32> = 1;
}

@Reflectable()
export class CompB extends Component {
   val: t<u32> = 2;
}

@Reflectable()
export class CompC extends Component {
   val: t<u32> = 3;
}

export async function make_test(storage_backend: IWorldStorageBackend) {
   describe('archetype graph transitions', () => {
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

      it('should reach the same archetype state regardless of component addition order', async () => {
         const e1 = await world.entity_create_direct();
         const e2 = await world.entity_create_direct();

         await world.component_add_multiple_direct(e1, [[CompA, { val: 10 }]]);
         await world.component_add_multiple_direct(e1, [[CompB, { val: 20 }]]);
         await world.component_add_multiple_direct(e1, [[CompC, { val: 30 }]]);

         await world.component_add_multiple_direct(e2, [[CompC, { val: 30 }]]);
         await world.component_add_multiple_direct(e2, [[CompA, { val: 10 }]]);
         await world.component_add_multiple_direct(e2, [[CompB, { val: 20 }]]);

         let count = 0;

         for (const [, [a, b, c]] of world.component_view<[typeof CompA, typeof CompB, typeof CompC]>([CompA, CompB, CompC])) {
            count++;

            expect(a.val).to_be(10);
            expect(b.val).to_be(20);
            expect(c.val).to_be(30);
         }

         expect(count).to_be(2, 'both entities should be in the ABC archetype');
      });

      it('should handle cyclic add/remove sequences without data corruption', async () => {
         const e = await world.entity_create_direct();

         await world.component_add_multiple_direct(e, [[CompA, { val: 100 }]]);
         await world.component_add_multiple_direct(e, [[CompB, { val: 200 }]]);
         let a = world.component_get(e, CompA);
         expect(a?.val).to_be(100, 'A preserved in AB');

         await world.component_remove_multiple_direct(e, [CompA]);
         let b = world.component_get(e, CompB);
         expect(b?.val).to_be(200, 'B preserved in B');
         expect(world.component_has(e, CompA)).to_be(false);

         await world.component_add_multiple_direct(e, [[CompC, { val: 300 }]]);
         await world.component_remove_multiple_direct(e, [CompB]);
         await world.component_add_multiple_direct(e, [[CompA, { val: 400 }]]);
         await world.component_remove_multiple_direct(e, [CompC]);

         expect(world.component_has(e, CompA)).to_be(true);
         expect(world.component_has(e, CompB)).to_be(false);
         expect(world.component_has(e, CompC)).to_be(false);

         a = world.component_get(e, CompA);
         expect(a?.val).to_be(400, 'A has correct final value');
      });
   });
}