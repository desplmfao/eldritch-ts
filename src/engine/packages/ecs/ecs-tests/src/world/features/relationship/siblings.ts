'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/features/relationship/siblings.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import { ComponentChildren } from '@eldritch-engine/ecs-core/ecs/components/relationship/children';

export async function make_test(storage_backend: IWorldStorageBackend) {
   describe('siblings', () => {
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

      it('should accumulate multiple siblings under one parent', async () => {
         const parent = await world.entity_create_direct();
         const child1 = await world.entity_create_direct();
         const child2 = await world.entity_create_direct();
         const child3 = await world.entity_create_direct();

         await world.entity_parent_set_direct(child1, parent);
         await world.entity_parent_set_direct(child2, parent);
         await world.entity_parent_set_direct(child3, parent);

         await world.tick();

         const children = world.entity_children_get(parent);
         expect(children.length).to_be(3);
         expect(children).to_contain(child1);
         expect(children).to_contain(child2);
         expect(children).to_contain(child3);
      });

      it('should remove a specific sibling without affecting others', async () => {
         const parent = await world.entity_create_direct();
         const c1 = await world.entity_create_direct();
         const c2 = await world.entity_create_direct();
         const c3 = await world.entity_create_direct();

         await world.entity_parent_set_direct(c1, parent);
         await world.entity_parent_set_direct(c2, parent);
         await world.entity_parent_set_direct(c3, parent);
         await world.tick();

         await world.entity_parent_set_direct(c2, undefined);
         await world.tick();

         const children = world.entity_children_get(parent);
         expect(children.length).to_be(2);
         expect(children).to_contain(c1);
         expect(children).not.to_contain(c2);
         expect(children).to_contain(c3);
      });

      it('should handle large sibling counts', async () => {
         const parent = await world.entity_create_direct();
         const count = 100;
         const ids = [];

         for (let i = 0; i < count; i++) {
            const c = await world.entity_create_direct();

            await world.entity_parent_set_direct(c, parent);

            ids.push(c);
         }

         await world.tick();

         const children_comp = world.component_get(parent, ComponentChildren);
         expect(children_comp?.source_entities.size).to_be(count);

         const children_query = world.entity_children_get(parent);
         expect(children_query.length).to_be(count);
      });
   });
}