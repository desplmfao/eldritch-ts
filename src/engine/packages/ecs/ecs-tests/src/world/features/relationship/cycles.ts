'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/features/relationship/cycles.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import { ComponentChildOf } from '@eldritch-engine/ecs-core/ecs/components/relationship/child_of';
import { ComponentChildren } from '@eldritch-engine/ecs-core/ecs/components/relationship/children';

export async function make_test(storage_backend: IWorldStorageBackend) {
   describe('cycles & recursion safety', () => {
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

      it('should handle direct parent-child cycles (A <-> B) during deletion without infinite recursion', async () => {
         const a = await world.entity_create_direct();
         const b = await world.entity_create_direct();

         await world.entity_parent_set_direct(a, b);
         await world.entity_parent_set_direct(b, a);

         await world.tick();

         expect(world.entity_is_alive(a)).to_be(true, 'A should be alive');
         expect(world.entity_is_alive(b)).to_be(true, 'B should be alive');

         await world.entity_delete_direct(a);

         expect(world.entity_is_alive(a)).to_be(false, 'A should be deleted');
         expect(world.entity_is_alive(b)).to_be(false, 'B should be deleted via recursion');
      });

      it('should reject self-parenting (A -> A)', async () => {
         const a = await world.entity_create_direct();

         const success = await world.entity_parent_set_direct(a, a);

         expect(success).to_be(false, 'should return false');

         const child_comp = world.component_get(a, ComponentChildOf);
         expect(child_comp).to_be_undefined('ComponentChildOf should not be added');

         const children_comp = world.component_get(a, ComponentChildren);
         expect(children_comp).to_be_undefined('ComponentChildren should not be added');
      });

      it('should handle large cycle chains (A -> B -> C -> A)', async () => {
         const a = await world.entity_create_direct();
         const b = await world.entity_create_direct();
         const c = await world.entity_create_direct();

         await world.entity_parent_set_direct(b, a);
         await world.entity_parent_set_direct(c, b);
         await world.entity_parent_set_direct(a, c);

         await world.tick();

         await world.entity_delete_direct(a);

         expect(world.entity_is_alive(a)).to_be(false, 'A should be deleted');
         expect(world.entity_is_alive(b)).to_be(false, 'B should be deleted');
         expect(world.entity_is_alive(c)).to_be(false, 'C should be deleted');
      });
   });
}