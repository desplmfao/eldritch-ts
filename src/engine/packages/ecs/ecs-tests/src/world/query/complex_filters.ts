'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/query/complex_filters.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import type { EntityId } from '@eldritch-engine/ecs-core/types/entity';
import { TickGroup } from '@eldritch-engine/ecs-core/types/schedule';

import { ComponentTag } from '@eldritch-engine/ecs-core/ecs/components/collaring/tag';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class A extends ComponentTag { }

@Reflectable()
export class B extends ComponentTag { }

@Reflectable()
export class C extends ComponentTag { }

@Reflectable()
export class D extends ComponentTag { }

@Reflectable()
export class E extends ComponentTag { }

export async function make_test(storage_backend: IWorldStorageBackend) {
   describe('complex query filters', () => {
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

      async function spawn(components: any[]) {
         return await world.entity_spawn_direct({
            components: components.map(c => [c, {}])
         });
      }

      async function get_results(options: any): Promise<EntityId[]> {
         const results: EntityId[] = [];

         for (const id of world.entity_view(options)) {
            results.push(id);
         }

         return results.sort((a, b) => a - b);
      }

      it('With<Or<A, B>>: matches entities having A OR B', async () => {
         const e_a = await spawn([A]);
         const e_b = await spawn([B]);
         const e_c = await spawn([C]);
         const e_ab = await spawn([A, B]);

         const results = await get_results({ with_or: [[A, B]] });

         expect(results).to_contain(e_a, 'e_a should be in results (has A)');
         expect(results).to_contain(e_b, 'e_b should be in results (has B)');
         expect(results).to_contain(e_ab, 'e_ab should be in results (has A and B)');
         expect(results).not.to_contain(e_c, 'e_c should NOT be in results (has neither)');
      });

      it('With<Or<A, B>> AND With<Or<C, D>>: matches intersection of groups', async () => {
         const e_ac = await spawn([A, C]);
         const e_ad = await spawn([A, D]);
         const e_bc = await spawn([B, C]);
         const e_bd = await spawn([B, D]);
         const e_a = await spawn([A]);
         const e_c = await spawn([C]);

         const results = await get_results({
            with_or: [
               [A, B],
               [C, D]
            ]
         });

         expect(results.length).to_be(4, 'should match exactly 4 entities');
         expect(results).to_include_all_members([e_ac, e_ad, e_bc, e_bd], 'should include all combinations');
         expect(results).not.to_contain(e_a, 'e_a fails second group');
         expect(results).not.to_contain(e_c, 'e_c fails first group');
      });

      it('Without<Or<A, B>>: matches entities having NEITHER A NOR B', async () => {
         const e_c = await spawn([C]);
         const e_a = await spawn([A, C]);
         const e_b = await spawn([B, C]);
         const e_ab = await spawn([A, B, C]);

         const results = await get_results({
            with: [C],
            without_or: [[A, B]]
         });

         expect(results).to_contain(e_c, 'e_c should pass (has C, no A/B)');
         expect(results.length).to_be(1, 'only e_c should match');
         expect(results).not.to_contain(e_a, 'e_a should fail (has A)');
         expect(results).not.to_contain(e_b, 'e_b should fail (has B)');
      });

      it('Option<T> in `with` should be a nop for filtering', async () => {
         const e_a = await spawn([A]);
         const e_b = await spawn([B]);

         const results = await get_results({ with_optional: [A] });

         expect(results).to_contain(e_a, 'e_a should be included');
         expect(results).to_contain(e_b, 'e_b should be included (option A ignored)');
      });

      it('reactive Added<A> AND With<B>', async () => {
         const e_ab_new = await spawn([B]);
         const e_a_new = await spawn([A]);

         await world.tick(TickGroup.Fixed);

         const e_ab_old = await spawn([A, B]);
         await world.tick(TickGroup.Fixed);

         await world.component_add_multiple_direct(e_ab_new, [[A, {}]]);

         const results = await get_results({
            with: [B],
            added: [A]
         });

         expect(results).to_contain(e_ab_new, 'e_ab_new should be included (just added A, has B)');
         expect(results).not.to_contain(e_ab_old, 'e_ab_old should be excluded (A was added previously, cleared)');
         expect(results).not.to_contain(e_a_new, 'e_a_new should be excluded (no B, A added previously)');
      });

      it('complex combination: (A or B) & !C & Added<D>', async () => {
         const f3 = await spawn([A, D]);

         await world.tick(TickGroup.Fixed);

         const m1 = await spawn([A, D]);
         const m2 = await spawn([B, D]);
         const f1 = await spawn([A, C, D]);
         const f2 = await spawn([D]);

         const results = await get_results({
            with_or: [[A, B]],
            without: [C],
            added: [D]
         });

         expect(results).to_contain(m1, 'm1 should match');
         expect(results).to_contain(m2, 'm2 should match');
         expect(results).not.to_contain(f1, 'f1 should fail (has C)');
         expect(results).not.to_contain(f2, 'f2 should fail (no A or B)');
         expect(results).not.to_contain(f3, 'f3 should fail (D added in previous tick)');
      });
   });
}