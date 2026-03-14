'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/entity/spawn/single.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, str } from '@eldritch-engine/type-utils/guerrero/markers';

import { World } from '@eldritch-engine/ecs-core/world';

import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import { Component } from '@eldritch-engine/ecs-core/types/component';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import { ComponentTag } from '@eldritch-engine/ecs-core/ecs/components/collaring/tag';

@Reflectable()
export class CompA extends Component {
   value: t<str> = 'a';
}

@Reflectable()
export class CompB extends ComponentTag { }

@Reflectable()
export class CompC extends ComponentTag { }

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('spawning single entities', () => {
      let world: World;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 2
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

      it('should spawn an entity directly with components', async () => {
         const entity_id = await world.entity_spawn_direct({
            components: [
               [CompA, {}],
               [CompB, {}]
            ]
         });

         expect(world.entity_is_alive(entity_id)).to_be(true, 'spawned entity should be alive');
         expect(world.component_has(entity_id, CompA)).to_be(true, 'CompA check');
         expect(world.component_has(entity_id, CompB)).to_be(true, 'CompB check');

         const comp_a = world.component_get(entity_id, CompA);
         expect(comp_a?.value).to_be('a', 'CompA value check');
      });

      it('should spawn an entity directly with children', async () => {
         const parent_id = await world.entity_spawn_direct({
            components: [
               [CompA, {}]
            ],
            children: [
               {
                  components: [
                     [CompB, {}]
                  ]
               },
               {
                  components: [
                     [CompC, {}]
                  ]
               }
            ]
         });

         await world.tick();

         expect(world.entity_is_alive(parent_id)).to_be(true, 'parent alive');
         const children = world.entity_children_get(parent_id);
         expect(children.length).to_be(2, 'child count');

         const child1_id = children.find(id => world.component_has(id, CompB));
         const child2_id = children.find(id => world.component_has(id, CompC));

         expect(child1_id).to_be_defined('child 1 check');
         expect(world.entity_is_alive(child1_id!)).to_be(true, 'child 1 alive');
         expect(world.entity_parent_get(child1_id!)).to_be(parent_id, 'child 1 parent check');

         expect(child2_id).to_be_defined('child 2 check');
         expect(world.entity_is_alive(child2_id!)).to_be(true, 'child 2 alive');
         expect(world.entity_parent_get(child2_id!)).to_be(parent_id, 'child 2 parent check');
      });

      it('should spawn an entity deferred with components', async () => {
         world.entity_spawn_defer({
            components: [
               [CompA, { value: 'deferred' }]
            ]
         });

         await world.update(Schedule.LastStartupFlush);

         const entity_id = world.entity_find_direct([CompA]);
         expect(entity_id).to_be_defined('entity found after deferred spawn');
         expect(world.entity_is_alive(entity_id!)).to_be(true, 'entity alive');
         const comp_a = world.component_get(entity_id!, CompA);
         expect(comp_a?.value).to_be('deferred', 'value check');
      });
   });
}