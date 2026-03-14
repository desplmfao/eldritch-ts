'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/query/entity_view.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { World } from '@eldritch-engine/ecs-core/world';

import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import type { EntityId } from '@eldritch-engine/ecs-core/types/entity';

import { ComponentTag } from '@eldritch-engine/ecs-core/ecs/components/collaring/tag';
import type { ComponentConstructor } from '@eldritch-engine/ecs-core/types/component';

@Reflectable()
export class CompA extends ComponentTag { }

@Reflectable()
export class CompB extends ComponentTag { }

@Reflectable()
export class CompC extends ComponentTag { }

@Reflectable()
export class CompD extends ComponentTag { }

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('entity_view queries', () => {
      let world: World;

      let e_a: EntityId;
      let e_ab: EntityId;
      let e_ac: EntityId;
      let e_abc: EntityId;
      let e_b: EntityId;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 5
            }
         });

         e_a = await world.entity_spawn_direct({
            components: [
               [CompA, {}]
            ]
         });

         e_ab = await world.entity_spawn_direct({
            components: [
               [CompA, {}],
               [CompB, {}]
            ]
         });

         e_ac = await world.entity_spawn_direct({
            components: [
               [CompA, {}],
               [CompC, {}]
            ]
         });

         e_abc = await world.entity_spawn_direct({
            components: [
               [CompA, {}],
               [CompB, {}],
               [CompC, {}]
            ]
         });

         e_b = await world.entity_spawn_direct({
            components: [
               [CompB, {}]
            ]
         });
      });

      after_each(async () => {
         await world.cleanup();
      });

      async function collect_view(
         options: {
            with?: ComponentConstructor[];
            without?: ComponentConstructor[];
         } = {}
      ): Promise<EntityId[]> {
         const results: EntityId[] = [];
         const view_iterator = world.entity_view(options);

         for await (const entity_id of view_iterator) {
            results.push(entity_id);
         }

         return results.sort((a, b) => a - b);
      }

      it('should find entities with a single component using `with`', async () => {
         const results = await collect_view({
            with: [CompA]
         });

         expect(results).to_equal([e_a, e_ab, e_ac, e_abc].sort((a, b) => a - b), 'should find all entities possessing A');
      });

      it('should find entities with multiple components using `with`', async () => {
         const results = await collect_view({
            with: [CompA, CompB]
         });

         expect(results).to_equal([e_ab, e_abc].sort((a, b) => a - b), 'should find intersection of A and B');
      });

      it('should find entities with a `without` filter', async () => {
         const results = await collect_view({
            with: [CompA],
            without: [CompC]
         });

         expect(results).to_equal([e_a, e_ab].sort((a, b) => a - b), 'should find all with A that lack C');
      });

      it('should find entities with both `with` and `without` filters', async () => {
         const results = await collect_view({
            with: [CompA, CompB],
            without: [CompC]
         });

         expect(results).to_equal([e_ab], 'should find AB but exclude ABC');
      });

      it('should find entities using only a `without` filter', async () => {
         const results = await collect_view({
            without: [CompC]
         });

         expect(results).to_equal([e_a, e_ab, e_b].sort((a, b) => a - b), 'should find every entity lacking C');
      });

      it('should return an empty iterator when no entities match', async () => {
         const results = await collect_view({
            with: [CompD]
         });

         expect(results.length).to_be(0, 'should return 0 results for unknown component');
      });

      it('should not include deleted entities in the results', async () => {
         let results = await collect_view({
            with: [CompA, CompB]
         });

         expect(results).to_contain(e_ab, 'sanity check: e_ab present');

         await world.entity_delete_direct(e_ab);

         results = await collect_view({
            with: [CompA, CompB]
         });

         expect(results).not.to_contain(e_ab, 'deleted entity should be filtered from query');
         expect(results).to_equal([e_abc], 'only abc remains');
      });

      it('should return an empty iterator for a query with no filters', async () => {
         const results = await collect_view({});
         const expected_all = [e_a, e_ab, e_ac, e_abc, e_b].sort((a, b) => a - b);

         expect(results).to_equal(expected_all, 'empty filters should match all entities');
      });
   });
}