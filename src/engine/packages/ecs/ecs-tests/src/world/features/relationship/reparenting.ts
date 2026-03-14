'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/features/relationship/reparenting.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

export async function make_test(storage_backend: IWorldStorageBackend) {
   describe('reparenting & subtrees', () => {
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

      it('should atomically swap a child from Parent A to Parent B', async () => {
         const parent_a = await world.entity_create_direct();
         const parent_b = await world.entity_create_direct();
         const child = await world.entity_create_direct();

         await world.entity_parent_set_direct(child, parent_a);
         await world.tick();

         expect(world.entity_children_get(parent_a)).to_contain(child);
         expect(world.entity_children_get(parent_b).length).to_be(0);

         await world.entity_parent_set_direct(child, parent_b);
         await world.tick();

         expect(world.entity_children_get(parent_a).length).to_be(0, 'Parent A should be empty');
         expect(world.entity_children_get(parent_b)).to_contain(child, 'Parent B should have child');
         expect(world.entity_parent_get(child)).to_be(parent_b, 'Child should point to Parent B');
      });

      it('should move an entire subtree when grafting a branch', async () => {
         const root1 = await world.entity_create_direct();
         const branch = await world.entity_create_direct();
         const leaf = await world.entity_create_direct();

         await world.entity_parent_set_direct(branch, root1);
         await world.entity_parent_set_direct(leaf, branch);
         await world.tick();

         const root2 = await world.entity_create_direct();

         await world.entity_parent_set_direct(branch, root2);
         await world.tick();

         expect(world.entity_children_get(root1).length).to_be(0);
         expect(world.entity_children_get(root2)).to_contain(branch);
         expect(world.entity_children_get(branch)).to_contain(leaf);
         expect(world.entity_parent_get(leaf)).to_be(branch);
      });
   });
}