'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/query/recursive.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, f32, str } from '@eldritch-engine/type-utils/guerrero/markers';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { Component } from '@eldritch-engine/ecs-core/types/component';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import type { Query, Related, Option } from '@eldritch-engine/ecs-core/types/markers';

import { ComponentMemberOf } from '@eldritch-engine/ecs-core/ecs/components/grouping/member_of';
import { ComponentChildOf } from '@eldritch-engine/ecs-core/ecs/components/relationship/child_of';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class Position extends Component {
   x: t<f32> = 0;
}

@Reflectable()
export class Velocity extends Component {
   vx: t<f32> = 0;
}

@Reflectable()
export class UnitName extends Component {
   value: t<str> = '';
}

export class TacticalInferenceSystem extends System {
   results: any[] = [];

   async update(
      query: Query<[
         UnitName,
         Related<Position, ComponentMemberOf>,
         Related<Related<Position, ComponentChildOf>, ComponentMemberOf>,
         Related<Related<Velocity, ComponentChildOf>, ComponentMemberOf>
      ]>
   ) {
      this.results = [];

      for (const [id, [name, squad_pos, cmd_pos, cmd_vel]] of query) {
         this.results.push({
            id,
            name: name.value,
            squad_x: squad_pos?.x,
            cmd_x: cmd_pos?.x,
            cmd_vx: cmd_vel?.vx
         });
      }
   }
}

export class OptionalCommanderSystem extends System {
   count = 0;
   found_commander = false;

   async update(
      query: Query<[
         UnitName,
         Related<Position, ComponentMemberOf>,
         Option<Related<Related<Position, ComponentChildOf>, ComponentMemberOf>>
      ]>
   ) {
      this.count = 0;
      this.found_commander = false;

      for (const [, [, , cmd_pos]] of query) {
         this.count++;

         if (cmd_pos) {
            this.found_commander = true;
         }
      }
   }
}

export class TestRecursivePlugin extends Plugin {
   tactical = new TacticalInferenceSystem();
   optional = new OptionalCommanderSystem();

   async build() {
      await this.scheduler.system_add(Schedule.FixedUpdate, this.tactical);
      await this.scheduler.system_add(Schedule.FixedUpdate, this.optional);

      return true;
   }
}

export async function make_test(storage_backend: IWorldStorageBackend) {
   describe('recursive system queries', () => {
      let world: World;
      let plugin: TestRecursivePlugin;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 4
            }
         });

         plugin = new TestRecursivePlugin();

         await world.add_plugins([
            new DefaultPlugins(),
            //
            plugin
         ]);

         await world.initialize();
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('should resolve mixed-depth components in a single system update', async () => {
         const commander = await world.entity_spawn_direct({
            components: [
               [Position, { x: 500 }],
               [Velocity, { vx: 10 }],
               [UnitName, { value: 'cmdr shepard' }]
            ]
         });

         const squad = await world.entity_spawn_direct({
            components: [
               [Position, { x: 100 }],
               [ComponentChildOf, { target_entity_id: commander }],
               [UnitName, { value: 'alpha squad' }]
            ]
         });

         const soldier = await world.entity_spawn_direct({
            components: [
               [UnitName, { value: 'garrus' }],
               [ComponentMemberOf, { target_entity_id: squad }]
            ]
         });

         await world.tick(Schedule.FixedUpdate);

         expect(plugin.tactical.results.length).to_be(1, 'should find the soldier');
         const data = plugin.tactical.results[0];

         expect(data.name).to_be('garrus', 'local data resolved');
         expect(data.squad_x).to_be(100, '1-hop data (squad) resolved');
         expect(data.cmd_x).to_be(500, '2-hop data (commander pos) resolved');
         expect(data.cmd_vx).to_be(10, '2-hop data (commander vel) resolved');
      });

      it('should handle broken chains using Option in systems', async () => {
         const lonely_squad = await world.entity_spawn_direct({
            components: [
               [Position, { x: 20 }],
               [UnitName, { value: 'lost squad' }]
            ]
         });

         await world.entity_spawn_direct({
            components: [
               [UnitName, { value: 'private ryan' }],
               [ComponentMemberOf, { target_entity_id: lonely_squad }]
            ]
         });

         await world.tick(Schedule.FixedUpdate);

         expect(plugin.optional.count).to_be(1, 'soldier should be found even without commander');
         expect(plugin.optional.found_commander).to_be(false, 'commander position should be undefined');
      });

      it('should traverse chains across different relationship types', async () => {
         const owner = await world.entity_spawn_direct({
            components: [
               [Position, { x: 99 }]
            ]
         });

         const group = await world.entity_spawn_direct({
            components: [
               [ComponentChildOf, { target_entity_id: owner }]
            ]
         });

         const asset = await world.entity_spawn_direct({
            components: [
               [UnitName, { value: 'shared asset' }],
               [ComponentMemberOf, { target_entity_id: group }]
            ]
         });

         await world.tick(Schedule.FixedUpdate);

         const data = plugin.tactical.results.find(r => r.id === asset);
         expect(data).to_be_defined();
         expect(data.cmd_x).to_be(99, 'found owner position via MemberOf then ChildOf');
      });
   });
}