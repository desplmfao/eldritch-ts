'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/component/find.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { World } from '@eldritch-engine/ecs-core/world';

import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { ComponentTag } from '@eldritch-engine/ecs-core/ecs/components/collaring/tag';

@Reflectable()
export class CompA extends ComponentTag {
}

@Reflectable()
export class CompB extends ComponentTag {
}

@Reflectable()
export class CompC extends ComponentTag {
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('entity_find_direct and entity_find_multiple_direct', () => {
      let world: World;

      let e1: number;
      let e2: number;
      let e3: number;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 2
            }
         });

         e1 = await world.entity_spawn_direct({
            components: [
               [CompA, {}]
            ]
         });

         e2 = await world.entity_spawn_direct({
            components: [
               [CompA, {}],
               [CompB, {}]
            ]
         });

         e3 = await world.entity_spawn_direct({
            components: [
               [CompA, {}],
               [CompB, {}]
            ]
         });
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('entity_find_direct should find an entity with a single component', () => {
         const found = world.entity_find_direct([CompA])!;

         expect([e1, e2, e3]).to_contain(found, 'should return any entity possessing CompA');
      });

      it('entity_find_direct should find an entity with multiple components', () => {
         const found = world.entity_find_direct([CompA, CompB])!;

         expect([e2, e3]).to_contain(found, 'should return any entity possessing both CompA and CompB');
      });

      it('entity_find_direct should return undefined if no entity matches', () => {
         const found = world.entity_find_direct([CompC]);
         expect(found).to_be_undefined('should return undefined for component no entity has');
      });

      it('entity_find_direct should not find deleted entities', async () => {
         await world.entity_delete_direct(e2);

         const found = world.entity_find_direct([CompA, CompB]);
         expect(found).to_be(e3, 'should skip deleted e2 and return e3');
      });

      it('entity_find_multiple_direct should find all entities with specified components', () => {
         const found = world.entity_find_multiple_direct([CompA, CompB]);
         expect(found.size).to_be(2, 'should find exactly 2 matches');
         expect(found).to_contain(e2, 'should contain e2');
         expect(found).to_contain(e3, 'should contain e3');
      });

      it('entity_find_multiple_direct should return an empty set if no entities match', () => {
         const found = world.entity_find_multiple_direct([CompC]);
         expect(found.size).to_be(0, 'should be empty for unknown component');
      });

      it('entity_find_multiple_direct should not find deleted entities', async () => {
         await world.entity_delete_direct(e2);

         const found = world.entity_find_multiple_direct([CompA, CompB]);
         expect(found.size).to_be(1, 'should find 1 remaining entity');
         expect(found).to_contain(e3, 'should contain e3');
      });
   });
}