'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/query/view.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { bool, str, t, u32 } from '@eldritch-engine/type-utils/guerrero/markers';

import type { IWorldStorageBackend, IViewOptions } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import type { Query, With, Without, Option, Or } from '@eldritch-engine/ecs-core/types/markers';
import { Component, type ComponentConstructor } from '@eldritch-engine/ecs-core/types/component';
import type { EntityId } from '@eldritch-engine/ecs-core/types/entity';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';

import { DefaultPlugins, register_in_all_logic_schedules } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class CompA extends Component {
   value: t<str> = 'A';
}

@Reflectable()
export class CompB extends Component {
   count: t<u32> = 0;
}

@Reflectable()
export class CompC extends Component {
   active: t<bool> = true;
}

@Reflectable()
export class CompD extends Component {
}

export class StressQuerySystem extends System {
   results_count = 0;

   async update(
      query: Query<[CompA, Option<CompB>], [With<[CompC, Or<CompD, CompB>]>, Without<[Or<CompA, CompC>, Option<CompD>]>]>
   ) {
      let count = 0;

      for (const [, [a, b]] of query) {
         count++;
      }

      this.results_count = count;
   }
}

export class OptionFilterSystem extends System {
   query_with_option_in_tuple_results: number = 0;
   query_with_option_wrapped_filter_results: number = 0;
   query_without_option_results: number = 0;

   update_with_option_in_tuple(
      query: Query<CompA, [With<[CompB, Option<CompC>]>]>
   ) {
      let count = 0;

      for (const _ of query) {
         count++;
      }

      this.query_with_option_in_tuple_results = count;
   }

   update_with_option_wrapped_filter(
      query: Query<[CompA], [Option<With<CompB>>]>
   ) {
      let count = 0;

      for (const _ of query) {
         count++;
      }

      this.query_with_option_wrapped_filter_results = count;
   }

   update_without_option(
      query: Query<CompA, [Without<Option<CompB>>]>
   ) {
      let count = 0;

      for (const _ of query) {
         count++;
      }

      this.query_without_option_results = count;
   }

   async update(
      q1: Query<CompA, [With<[CompB, Option<CompC>]>]>,
      q2: Query<CompA, [Option<With<CompB>>]>,
      q3: Query<CompA, [Without<Option<CompB>>]>
   ) {
      this.update_with_option_in_tuple(q1);
      this.update_with_option_wrapped_filter(q2);
      this.update_without_option(q3);
   }
}

export class TestQueryPlugin extends Plugin {
   stress_system = new StressQuerySystem();
   option_system = new OptionFilterSystem();

   async build() {
      await register_in_all_logic_schedules(this.scheduler, [
         this.stress_system,
         this.option_system
      ]);

      return true;
   }
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('view queries and granular filtering', () => {
      let world: World;
      let plugin: TestQueryPlugin;

      let e_a: EntityId;
      let e_ab: EntityId;
      let e_ac: EntityId;
      let e_b: EntityId;
      let e_c: EntityId;
      let e_abc: EntityId;
      let e_abcd: EntityId;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 2
            }
         });

         plugin = new TestQueryPlugin();

         await world.add_plugins([
            new DefaultPlugins(),
            //
            plugin
         ]);

         await world.initialize();

         e_a = await world.entity_spawn_direct({
            components: [[CompA, {}]]
         });

         e_ab = await world.entity_spawn_direct({
            components: [
               [CompA, { value: 'from e_ab' }],
               [CompB, { count: 123 }]
            ]
         });

         e_ac = await world.entity_spawn_direct({
            components: [
               [CompA, {}],
               [CompC, {}]
            ]
         });

         e_b = await world.entity_spawn_direct({
            components: [[CompB, {}]]
         });

         e_c = await world.entity_spawn_direct({
            components: [[CompC, {}]]
         });

         e_abc = await world.entity_spawn_direct({
            components: [
               [CompA, {}],
               [CompB, {}],
               [CompC, {}]
            ]
         });

         e_abcd = await world.entity_spawn_direct({
            components: [
               [CompA, {}],
               [CompB, {}],
               [CompC, {}],
               [CompD, {}]
            ]
         });
      });

      after_each(async () => {
         await world.cleanup();
      });

      async function collect_view(
         components: ComponentConstructor[],
         options?: IViewOptions
      ) {
         const results = [];
         const component_names = components.map(c => c);
         const view_iterator = world.component_view(component_names, options);

         for await (const result of view_iterator) {
            results.push([...result]);
         }

         return results.sort((a, b) => (a[0] as number) - (b[0] as number));
      }

      describe('basic filtering', () => {
         it('should find entities with a single component', async () => {
            const results = await collect_view([CompA]);
            expect(results.map(r => r[0])).to_equal([e_a, e_ab, e_ac, e_abc, e_abcd].sort((a, b) => a - b));
         });

         it('should filter using `with`', async () => {
            const results = await collect_view([CompA], { with: [CompC] });
            expect(results.map(r => r[0])).to_equal([e_ac, e_abc, e_abcd].sort((a, b) => a - b));
         });

         it('should filter using `without`', async () => {
            const results = await collect_view([CompA], { without: [CompB] });
            expect(results.map(r => r[0])).to_equal([e_a, e_ac].sort((a, b) => a - b));
         });
      });

      describe('or filtering', () => {
         it('should match archetypes containing at least one from an or group', async () => {
            const results = await collect_view([CompA], { with_or: [[CompB, CompC]] });
            expect(results.map(r => r[0])).to_equal([e_ab, e_ac, e_abc, e_abcd].sort((a, b) => a - b));
         });
      });

      describe('marker tests (option, or)', () => {
         it('should treat option inside with/without as a nop', async () => {
            await world.update(Schedule.FixedUpdate);

            expect(plugin.option_system.query_with_option_in_tuple_results).to_be(3);
            expect(plugin.option_system.query_with_option_wrapped_filter_results).to_be(5);
            expect(plugin.option_system.query_without_option_results).to_be(5);
         });

         it('should handle complex intersections', async () => {
            await world.update(Schedule.FixedUpdate);

            expect(plugin.stress_system.results_count).to_be(0);
         });
      });
   });
}