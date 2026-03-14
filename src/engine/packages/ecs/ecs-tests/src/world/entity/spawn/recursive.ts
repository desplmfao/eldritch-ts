'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/entity/spawn/recursive.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, str } from '@eldritch-engine/type-utils/guerrero/markers';

import { World } from '@eldritch-engine/ecs-core/world';

import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import type { EntityId } from '@eldritch-engine/ecs-core/types/entity';
import { Component } from '@eldritch-engine/ecs-core/types/component';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class Name extends Component {
   name?: t<str>;
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('recursive entity spawning', () => {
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

      it('should recursively spawn a multi-level hierarchy (deferred)', async () => {
         world.entity_spawn_defer({
            components: [
               [Name, { name: 'parent' }]
            ],
            children: [
               {
                  components: [
                     [Name, { name: 'child 1' }]
                  ],
                  children: [
                     {
                        components: [
                           [Name, { name: 'grandchild 1.1' }]
                        ]
                     },
                     {
                        components: [
                           [Name, { name: 'grandchild 1.2' }]
                        ]
                     }
                  ]
               },
               {
                  components: [
                     [Name, { name: 'child 2' }]
                  ]
               }
            ]
         });

         await world.tick();

         const parent_id = world.entity_find_direct([Name]);
         expect(parent_id).to_be_defined('parent should be found');
         expect(world.component_get(parent_id!, Name)?.name).to_be('parent', 'parent name correct');

         const children_ids = world.entity_children_get(parent_id!);
         expect(children_ids.length).to_be(2, 'parent should have 2 children');

         let child1_id!: EntityId;
         let child2_id!: EntityId;

         for (const id of children_ids) {
            const name_comp = world.component_get(id, Name);

            if (name_comp?.name === 'child 1') {
               child1_id = id;
            }

            if (name_comp?.name === 'child 2') {
               child2_id = id;
            }
         }

         expect(child1_id).to_be_defined('child 1 found');
         expect(child2_id).to_be_defined('child 2 found');

         const grandchildren_ids = world.entity_children_get(child1_id!);
         expect(grandchildren_ids.length).to_be(2, 'child 1 should have 2 grandchildren');

         let grandchild1_name!: string;
         let grandchild2_name!: string;

         for (const id of grandchildren_ids) {
            const name_comp = world.component_get(id, Name);

            if (name_comp?.name === 'grandchild 1.1') {
               grandchild1_name = name_comp.name;

               expect(world.entity_parent_get(id)).to_be(child1_id, 'grandchild 1.1 parent correct');
            }

            if (name_comp?.name === 'grandchild 1.2') {
               grandchild2_name = name_comp.name;

               expect(world.entity_parent_get(id)).to_be(child1_id, 'grandchild 1.2 parent correct');
            }
         }

         expect(grandchild1_name).to_be('grandchild 1.1', 'grandchild 1.1 name check');
         expect(grandchild2_name).to_be('grandchild 1.2', 'grandchild 1.2 name check');

         expect(world.entity_children_get(child2_id!).length).to_be(0, 'child 2 should have 0 grandchildren');
      });

      it('should recursively spawn a multi-level hierarchy (direct)', async () => {
         const parent_id = await world.entity_spawn_direct({
            components: [
               [Name, { name: 'parent' }]
            ],
            children: [
               {
                  components: [
                     [Name, { name: 'child 1' }]
                  ],
                  children: [
                     {
                        components: [
                           [Name, { name: 'grandchild 1.1' }]
                        ]
                     },
                     {
                        components: [
                           [Name, { name: 'grandchild 1.2' }]
                        ]
                     }
                  ]
               },
               {
                  components: [
                     [Name, { name: 'child 2' }]
                  ]
               }
            ]
         });

         await world.tick();

         expect(parent_id).to_be_defined('parent should be created');
         expect(world.component_get(parent_id!, Name)?.name).to_be('parent', 'parent name check');

         const children_ids = world.entity_children_get(parent_id!);
         expect(children_ids.length).to_be(2, 'parent child count check');

         let child1_id!: EntityId;
         let child2_id!: EntityId;

         for (const id of children_ids) {
            const name_comp = world.component_get(id, Name);

            if (name_comp?.name === 'child 1') {
               child1_id = id;
            }

            if (name_comp?.name === 'child 2') {
               child2_id = id;
            }
         }

         expect(child1_id).to_be_defined('child 1 check');
         expect(child2_id).to_be_defined('child 2 check');

         const grandchildren_ids = world.entity_children_get(child1_id!);
         expect(grandchildren_ids.length).to_be(2, 'grandchildren count check');

         let grandchild1_found = false;
         let grandchild2_found = false;

         for (const id of grandchildren_ids) {
            const name_comp = world.component_get(id, Name);

            if (name_comp?.name === 'grandchild 1.1') {
               grandchild1_found = true;
            }

            if (name_comp?.name === 'grandchild 1.2') {
               grandchild2_found = true;
            }
         }

         expect(grandchild1_found).to_be(true, 'grandchild 1.1 found');
         expect(grandchild2_found).to_be(true, 'grandchild 1.2 found');
      });
   });
}