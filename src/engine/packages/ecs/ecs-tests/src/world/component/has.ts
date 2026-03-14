'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/component/has.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { World } from '@eldritch-engine/ecs-core/world';

import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import type { EntityId } from '@eldritch-engine/ecs-core/types/entity';

import { ComponentTag } from '@eldritch-engine/ecs-core/ecs/components/collaring/tag';

@Reflectable()
export class CompA extends ComponentTag {
}

@Reflectable()
export class CompB extends ComponentTag {
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('component_has and component_has_multiple', () => {
      let world: World;
      let entity_id: EntityId;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 2
            }
         });

         entity_id = await world.entity_create_direct();

         await world.component_add_multiple_direct(entity_id, [[CompA, {}]]);
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('component_has should return true if component exists', () => {
         expect(world.component_has(entity_id, CompA)).to_be(true, 'entity should have CompA');
      });

      it('component_has should return false if component does not exist', () => {
         expect(world.component_has(entity_id, CompB)).to_be(false, 'entity should not have CompB');
      });

      /// #if IS_SAFETY_ENABLED
      it('component_has should return false for a non-existent entity', () => {
         expect(world.component_has(999, CompA)).to_be(false, 'non-existent entity check');
      });

      it('component_has should return false for a deleted entity', async () => {
         await world.entity_delete_direct(entity_id);

         expect(world.component_has(entity_id, CompA)).to_be(false, 'deleted entity check');
      });

      it('component_has_multiple should return all false for a non-existent entity', () => {
         const results = world.component_has_multiple(999, [CompA, CompB]);
         expect(results).to_equal([false, false], 'non-existent entity multi-check');
      });
      /// #endif

      it('component_has_multiple should return in order', async () => {
         const results = world.component_has_multiple(entity_id, [CompA, CompB]);

         expect(results).to_equal([true, false], 'should return [has A, has B]');
      });
   });
}