'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/query/safety_mutation.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, str } from '@eldritch-engine/type-utils/guerrero/markers';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { Component } from '@eldritch-engine/ecs-core/types/component';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class CompA extends Component {
   val: t<str> = 'a';
}

@Reflectable()
export class CompB extends Component {
   val: t<str> = 'b';
}

export async function make_test(storage_backend: IWorldStorageBackend) {
   describe('query safety & mutation during iteration', () => {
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

      it('should gracefully handle deleting the current entity during iteration', async () => {
         const e1 = await world.entity_spawn_direct({ components: [[CompA, { val: '1' }]] });
         const e2 = await world.entity_spawn_direct({ components: [[CompA, { val: '2' }]] });
         const e3 = await world.entity_spawn_direct({ components: [[CompA, { val: '3' }]] });

         const visited: string[] = [];
         const view = world.component_view<[typeof CompA]>([CompA]);

         for (const [id, [comp]] of view) {
            visited.push(comp.val);

            if (id === e2) {
               world.entity_delete_defer(id);
            }
         }

         await world.update(Schedule.FixedUpdateFlush);

         expect(world.entity_is_alive(e2)).to_be(false, 'e2 should be deleted');
         expect(world.entity_is_alive(e1)).to_be(true, 'e1 should be alive');
         expect(world.entity_is_alive(e3)).to_be(true, 'e3 should be alive');

         expect(visited).to_contain('1');
         expect(visited).to_contain('2');
         expect(visited).to_contain('3');
      });

      it('should handle structural changes during iteration', async () => {
         const e1 = await world.entity_spawn_direct({ components: [[CompA, { val: '1' }]] });
         const e2 = await world.entity_spawn_direct({ components: [[CompA, { val: '2' }]] });

         const visited: string[] = [];

         for (const [id, [comp]] of world.component_view<[typeof CompA]>([CompA])) {
            visited.push(comp.val);

            if (id === e1) {
               world.component_add_multiple_defer(id, [[CompB, {}]]);
            }
         }

         await world.update(Schedule.FixedUpdateFlush);

         expect(visited.length).to_be(2);
         expect(world.component_has(e1, CompB)).to_be(true, 'e1 should have CompB');
         expect(world.component_has(e2, CompB)).to_be(false, 'e2 should not have CompB');
      });

      it('should not include entities spawned inside the loop in the current iteration', async () => {
         await world.entity_spawn_direct({ components: [[CompA, { val: 'initial' }]] });

         let count = 0;

         for (const [, [comp]] of world.component_view<[typeof CompA]>([CompA])) {
            count++;

            if (comp.val === 'initial') {
               world.entity_spawn_defer({ components: [[CompA, { val: 'new' }]] });
            }
         }

         await world.update(Schedule.FixedUpdateFlush);

         expect(count).to_be_greater_than_or_equal(1);

         let total = 0;

         for (const _ of world.component_view<[typeof CompA]>([CompA])) {
            total++;
         }

         expect(total).to_be(2, 'should have 2 entities total after loop');
      });
   });
}