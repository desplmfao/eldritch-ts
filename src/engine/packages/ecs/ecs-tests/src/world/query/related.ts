'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/query/related.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, f32 } from '@eldritch-engine/type-utils/guerrero/markers';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend, QueryRequest } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { Component, type ComponentConstructor } from '@eldritch-engine/ecs-core/types/component';

import { ComponentChildOf } from '@eldritch-engine/ecs-core/ecs/components/relationship/child_of';
import { ComponentMemberOf } from '@eldritch-engine/ecs-core/ecs/components/grouping/member_of';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class Position extends Component {
   x: t<f32> = 0;
   y: t<f32> = 0;
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('recursive related component queries (Related<C, R>)', () => {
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

      it('should fetch component from related entity (1-hop regression)', async () => {
         const parent = await world.entity_spawn_direct({
            components: [
               [Position, { x: 100, y: 200 }]
            ]
         });

         const child = await world.entity_spawn_direct({
            components: [
               [Position, { x: 10, y: 20 }],
               [ComponentChildOf, { target_entity_id: parent }]
            ]
         });

         let count = 0;

         for (const [e, [pos, parent_pos]] of world.component_view<[typeof Position, typeof Position]>([
            Position,
            {
               ctor: Position,
               relations: [ComponentChildOf]
            }
         ])) {
            if (e === child) {
               count++;

               expect(pos.x).to_be(10, 'child local position x');
               expect(parent_pos).to_be_defined('related component resolved');
               expect(parent_pos!.x).to_be(100, 'parent position x');
            }
         }

         expect(count).to_be(1);
      });

      it('should traverse recursive relationships (2-hops)', async () => {
         const grandparent = await world.entity_spawn_direct({
            components: [
               [Position, { x: 500 }]
            ]
         });

         const parent = await world.entity_spawn_direct({
            components: [
               [ComponentChildOf, { target_entity_id: grandparent }]
            ]
         });

         const child = await world.entity_spawn_direct({
            components: [
               [ComponentChildOf, { target_entity_id: parent }]
            ]
         });

         let count = 0;

         for (const [e, [gp_pos]] of world.component_view<[typeof Position]>([
            {
               ctor: Position,
               relations: [ComponentChildOf, ComponentChildOf]
            }
         ])) {
            if (e === child) {
               count++;
               expect(gp_pos).to_be_defined('grandparent position found from child');
               expect(gp_pos!.x).to_be(500);
            }
         }

         expect(count).to_be(1);
      });

      it('should traverse mixed relationship types (2-hops mixed)', async () => {
         const group = await world.entity_spawn_direct({
            components: [
               [Position, { x: 999 }]
            ]
         });

         const owner = await world.entity_spawn_direct({
            components: [
               [ComponentMemberOf, { target_entity_id: group }]
            ]
         });

         const asset = await world.entity_spawn_direct({
            components: [
               [ComponentChildOf, { target_entity_id: owner }]
            ]
         });

         let count = 0;

         for (const [e, [group_pos]] of world.component_view<[typeof Position]>([
            {
               ctor: Position,
               relations: [ComponentChildOf, ComponentMemberOf]
            }
         ])) {
            if (e === asset) {
               count++;

               expect(group_pos).to_be_defined('group position found from asset via owner');
               expect(group_pos!.x).to_be(999);
            }
         }

         expect(count).to_be(1);
      });

      it('should return undefined if an intermediate link is deleted', async () => {
         const grandparent = await world.entity_spawn_direct({
            components: [
               [Position, { x: 500 }]
            ]
         });

         const parent = await world.entity_spawn_direct({
            components: [
               [ComponentChildOf, { target_entity_id: grandparent }]
            ]
         });

         const child = await world.entity_spawn_direct({
            components: [
               [ComponentChildOf, { target_entity_id: parent }]
            ]
         });

         await world.entity_delete_direct(parent);

         let count = 0;

         for (const [e, [gp_pos]] of world.component_view<[typeof Position]>([
            {
               ctor: Position,
               relations: [ComponentChildOf, ComponentChildOf]
            }
         ])) {
            if (e === child) {
               count++;

               expect(gp_pos).to_be_undefined('chain is broken because parent is dead');
            }
         }

         expect(count).to_be(1);
      });

      it('should return undefined if a link points to entity_id_none (0)', async () => {
         const child = await world.entity_spawn_direct({
            components: [
               [ComponentChildOf, { target_entity_id: 0 }]
            ]
         });

         let found = false;

         for (const [e, [gp_pos]] of world.component_view<[typeof Position]>([
            {
               ctor: Position,
               relations: [ComponentChildOf, ComponentChildOf]
            }
         ])) {
            if (e === child) {
               found = true;

               expect(gp_pos).to_be_undefined('immediate null link returns undefined');
            }
         }

         expect(found).to_be(true);
      });

      it('should handle deep traversal (4-hops)', async () => {
         const root = await world.entity_spawn_direct({ components: [[Position, { x: 1 }]] });

         const l1 = await world.entity_spawn_direct({ components: [[ComponentChildOf, { target_entity_id: root }]] });
         const l2 = await world.entity_spawn_direct({ components: [[ComponentChildOf, { target_entity_id: l1 }]] });
         const l3 = await world.entity_spawn_direct({ components: [[ComponentChildOf, { target_entity_id: l2 }]] });
         const l4 = await world.entity_spawn_direct({ components: [[ComponentChildOf, { target_entity_id: l3 }]] });

         let val = -1;

         for (const [e, [pos]] of world.component_view<[typeof Position]>([
            {
               ctor: Position,
               relations: [
                  ComponentChildOf,
                  ComponentChildOf,
                  ComponentChildOf,
                  ComponentChildOf
               ]
            }
         ])) {
            if (e === l4) {
               val = pos?.x ?? -1;
            }
         }

         expect(val).to_be(1, 'successfully traversed 4 generations');
      });

      it('should return undefined if target lacks component but chain is valid', async () => {
         const parent_no_pos = await world.entity_create_direct();

         const child = await world.entity_spawn_direct({
            components: [
               [ComponentChildOf, { target_entity_id: parent_no_pos }]
            ]
         });

         for (const [e, [pos]] of world.component_view<[typeof Position]>([
            {
               ctor: Position,
               relations: [ComponentChildOf]
            }
         ])) {
            if (e === child) {
               expect(pos).to_be_undefined('target exists but has no Position');
            }
         }
      });
   });
}