'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/features/relationship/constraints.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

export async function make_test(storage_backend: IWorldStorageBackend) {
   describe('constraints & safety', () => {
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

      /// #if IS_SAFETY_ENABLED
      it('should throw when trying to parent a dead entity', async () => {
         const parent = await world.entity_create_direct();
         const dead_child = await world.entity_create_direct();
         await world.entity_delete_direct(dead_child);

         expect(world.entity_parent_set_direct(dead_child, parent)).rejects.to_throw(/cannot set parent, child entity is not alive/);
      });

      it('should throw when trying to set a dead entity as parent', async () => {
         const child = await world.entity_create_direct();
         const dead_parent = await world.entity_create_direct();
         await world.entity_delete_direct(dead_parent);

         expect(world.entity_parent_set_direct(child, dead_parent)).rejects.to_throw(/target parent entity is not alive/);
      });
      /// #endif

      it('should gracefully handle deletion of a parent that a child was just moved to', async () => {
         const child = await world.entity_create_direct();
         const p1 = await world.entity_create_direct();
         const p2 = await world.entity_create_direct();

         await world.entity_parent_set_direct(child, p1);
         await world.tick();

         await world.entity_parent_set_direct(child, p2);

         await world.entity_delete_direct(p2);
         await world.tick();

         expect(world.entity_is_alive(child)).to_be(false, 'child should be deleted because its new parent was deleted');
      });
   });
}