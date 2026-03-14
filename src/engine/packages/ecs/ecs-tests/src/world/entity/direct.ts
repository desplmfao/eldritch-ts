'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/entity/direct.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { World } from '@eldritch-engine/ecs-core/world';

import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import { EventComponentRemoved } from '@eldritch-engine/ecs-core/ecs/events/core_events';
import type { EventReader } from '@eldritch-engine/ecs-core/types/markers';
import { entity_index } from '@eldritch-engine/ecs-core/types/entity';

import { ComponentChildOf } from '@eldritch-engine/ecs-core/ecs/components/relationship/child_of';
import { ComponentTag } from '@eldritch-engine/ecs-core/ecs/components/collaring/tag';

import { ResourceEntitiesDeleted } from '@eldritch-engine/ecs-core/ecs/resources/core';

import { register_in_all_flush_schedules, DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class CompA extends ComponentTag {
}

@Reflectable()
export class CompB extends ComponentTag {
}

export class SystemComponentRemovedCollector extends System {
   static events: EventComponentRemoved[] = [];

   update(reader: EventReader<EventComponentRemoved>) {
      for (const event of reader) {
         SystemComponentRemovedCollector.events.push(event);
      }
   }
}

export class TestEventPlugin extends Plugin {
   async build() {
      await register_in_all_flush_schedules(
         this.scheduler,
         [
            new SystemComponentRemovedCollector()
         ]
      );

      return true;
   }
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('direct entity operations', () => {
      let world: World;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 2
            }
         });

         await world.add_plugins([
            new DefaultPlugins(),
            //
            new TestEventPlugin()
         ]);

         await world.initialize();
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('should create an entity directly and confirm it is alive', async () => {
         const entity_id = await world.entity_create_direct();
         expect(entity_id).to_be_greater_than(0, 'entity id should be valid');
         expect(world.entity_is_alive(entity_id)).to_be(true, 'new entity should be alive');
      });

      it('should delete an entity directly and confirm it is not alive', async () => {
         const entity_id = await world.entity_create_direct();
         expect(world.entity_is_alive(entity_id)).to_be(true, 'sanity check: alive before delete');

         const deleted = await world.entity_delete_direct(entity_id);
         expect(deleted).to_be(true, 'delete operation should return true');
         expect(world.entity_is_alive(entity_id)).to_be(false, 'entity should be dead');
      });

      it('should fire component_removed events for all components on direct deletion', async () => {
         const entity_id = await world.entity_spawn_direct({
            components: [
               [CompA, {}],
               [CompB, {}]
            ]
         });

         await world.entity_delete_direct(entity_id);
         await world.update(Schedule.FixedUpdateFlush);

         expect(SystemComponentRemovedCollector.events.length).to_be(2, 'should collect 2 removed events');

         const removed_comp_names = SystemComponentRemovedCollector.events.map(e => e.component.constructor);
         expect(removed_comp_names).to_contain(CompA, 'should report CompA removed');
         expect(removed_comp_names).to_contain(CompB, 'should report CompB removed');
      });

      it('should reuse a deleted entity index (generational index)', async () => {
         const entity_id1 = await world.entity_create_direct();
         await world.entity_delete_direct(entity_id1);

         const deleted_pool = world.storage.get(ResourceEntitiesDeleted);
         const index1 = entity_index(entity_id1);

         expect(deleted_pool?.data.has(index1)).to_be(true, 'index should be in deleted pool');

         const entity_id2 = await world.entity_create_direct();
         const index2 = entity_index(entity_id2);

         expect(index2).to_be(index1, 'should reuse the index');
         expect(entity_id2).not.to_be(entity_id1, 'should NOT reuse the exact id (generation should increment)');

         expect(deleted_pool?.data.has(index1)).to_be(false, 'index should be removed from deleted pool');
      });

      it('should delete multiple entities directly', async () => {
         const e1 = await world.entity_create_direct();
         const e2 = await world.entity_create_direct();
         const e3 = await world.entity_create_direct();

         const results = await world.entity_delete_multiple_direct([e1, e3]);
         expect(results.get(e1)).to_be(true, 'e1 deletion result');
         expect(results.get(e2)).to_be_undefined('e2 should not be in result map');
         expect(results.get(e3)).to_be(true, 'e3 deletion result');

         expect(world.entity_is_alive(e1)).to_be(false, 'e1 should be dead');
         expect(world.entity_is_alive(e2)).to_be(true, 'e2 should still be alive');
         expect(world.entity_is_alive(e3)).to_be(false, 'e3 should be dead');
      });

      it('should find a single entity with specified components', async () => {
         const e1 = await world.entity_create_direct();
         await world.component_add_multiple_direct(e1, [[CompA, {}]]);

         const e2 = await world.entity_create_direct();
         await world.component_add_multiple_direct(e2, [[CompA, {}], [CompB, {}]]);

         const found_id = world.entity_find_direct([CompA, CompB]);
         expect(found_id).to_be(e2, 'should find e2 with A and B');
      });

      it('should return undefined when no entity matches find query', async () => {
         const e1 = await world.entity_create_direct();
         await world.component_add_multiple_direct(e1, [[CompA, {}]]);

         const found_id = world.entity_find_direct([CompA, CompB]);
         expect(found_id).to_be_undefined('should not find matching entity');
      });

      it('should find multiple entities with specified components', async () => {
         const e1 = await world.entity_create_direct();
         await world.component_add_multiple_direct(e1, [[CompA, {}], [CompB, {}]]);

         const e2 = await world.entity_create_direct();
         await world.component_add_multiple_direct(e2, [[CompB, {}]]);

         const e3 = await world.entity_create_direct();
         await world.component_add_multiple_direct(e3, [[CompA, {}], [CompB, {}]]);

         const found_ids = world.entity_find_multiple_direct([CompA, CompB]);
         expect(found_ids.size).to_be(2, 'should find 2 matches');
         expect(found_ids).to_contain(e1, 'should find e1');
         expect(found_ids).to_contain(e3, 'should find e3');
      });

      it(`should set an entity's parent directly`, async () => {
         const parent_id = await world.entity_create_direct();
         const child_id = await world.entity_create_direct();

         const success = await world.entity_parent_set_direct(child_id, parent_id);
         expect(success).to_be(true, 'parent set should succeed');

         await world.tick();

         const child_of_comp = world.component_get(child_id, ComponentChildOf);
         expect(child_of_comp).to_be_defined('child component should exist');
         expect(child_of_comp?.target_entity_id).to_be(parent_id, 'child component should point to parent');

         expect(world.entity_parent_get(child_id)).to_be(parent_id, 'world query should return parent');
         expect(world.entity_children_get(parent_id)).to_contain(child_id, 'world query should return child');
      });

      it(`should remove an entity's parent directly`, async () => {
         const parent_id = await world.entity_create_direct();
         const child_id = await world.entity_create_direct();
         await world.entity_parent_set_direct(child_id, parent_id);
         await world.tick();

         expect(world.entity_parent_get(child_id)).to_be(parent_id, 'sanity check: parent set');

         await world.entity_parent_set_direct(child_id, undefined);
         await world.tick();

         expect(world.entity_parent_get(child_id)).to_be_undefined('parent should be undefined');
         expect(world.component_has(child_id, ComponentChildOf)).to_be(false, 'ComponentChildOf should be removed');
         expect(world.entity_children_get(parent_id)).not.to_contain(child_id, 'child should be removed from parent list');
      });
   });
}