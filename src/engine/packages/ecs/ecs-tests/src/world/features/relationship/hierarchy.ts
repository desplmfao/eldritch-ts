'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/features/relationship/hierarchy.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';

import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import type { EventReader } from '@eldritch-engine/ecs-core/types/markers';
import { EventEntityParentSet } from '@eldritch-engine/ecs-core/ecs/events/core_events';

import { ComponentChildOf } from '@eldritch-engine/ecs-core/ecs/components/relationship/child_of';
import { ComponentChildren } from '@eldritch-engine/ecs-core/ecs/components/relationship/children';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';
import { register_in_all_flush_schedules } from '@eldritch-engine/ecs-core/ecs/default_plugins';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';

export class SystemParentSetEventCollector extends System {
   static events: EventEntityParentSet[] = [];

   update(reader: EventReader<EventEntityParentSet>) {
      for (const event of reader) {
         SystemParentSetEventCollector.events.push(event);
      }
   }
}

export class TestEventPlugin extends Plugin {
   async build() {
      await register_in_all_flush_schedules(
         this.scheduler,
         [
            new SystemParentSetEventCollector()
         ]
      );

      return true;
   }
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('hierarchy', () => {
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

         SystemParentSetEventCollector.events = [];
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('should automatically add ComponentChildren when ComponentChildOf is added', async () => {
         const parent_id = await world.entity_create_direct();
         const child_id = await world.entity_create_direct();

         expect(world.component_has(parent_id, ComponentChildren)).to_be(false, 'parent should not have children component yet');

         await world.component_add_multiple_direct(
            child_id,
            [
               [ComponentChildOf, { target_entity_id: parent_id }]
            ]
         );

         await world.tick();

         expect(world.component_has(parent_id, ComponentChildren)).to_be(true, 'parent should now have children tracking component');

         const children_comp = world.component_get(parent_id, ComponentChildren);
         expect(children_comp?.source_entities.has(child_id)).to_be(true, 'child id should be in parent set');
      });

      it('should automatically remove from ComponentChildren when ComponentChildOf is removed', async () => {
         const parent_id = await world.entity_create_direct();
         const child_id = await world.entity_create_direct();

         await world.component_add_multiple_direct(child_id, [[ComponentChildOf, { target_entity_id: parent_id }]]);
         await world.tick();

         await world.component_remove_multiple_direct(child_id, [ComponentChildOf]);
         await world.tick();

         expect(world.component_has(parent_id, ComponentChildren)).to_be(false, 'parent tracking component should be removed when empty');
      });

      it('should update old and new parents when ComponentChildOf target changes', async () => {
         const parent1_id = await world.entity_create_direct();
         const parent2_id = await world.entity_create_direct();
         const child_id = await world.entity_create_direct();

         await world.component_add_multiple_direct(child_id, [[ComponentChildOf, { target_entity_id: parent1_id }]]);
         await world.tick();
         expect(world.entity_children_get(parent1_id)).to_contain(child_id, 'child linked to first parent');

         await world.component_add_multiple_direct(child_id, [[ComponentChildOf, { target_entity_id: parent2_id }]]);
         await world.tick();

         expect(world.component_has(parent1_id, ComponentChildren)).to_be(false, 'first parent tracking should be removed');
         expect(world.entity_children_get(parent2_id)).to_contain(child_id, 'child should move to second parent');
         expect(world.entity_parent_get(child_id)).to_be(parent2_id, 'child parent lookup check');
      });

      it('should recursively delete children when parent is deleted (linked_spawn: true)', async () => {
         const parent_id = await world.entity_create_direct();
         const child_id = await world.entity_create_direct();
         const grandchild_id = await world.entity_create_direct();

         await world.entity_parent_set_direct(child_id, parent_id);
         await world.entity_parent_set_direct(grandchild_id, child_id);
         await world.tick();

         expect(world.entity_is_alive(parent_id)).to_be(true, 'parent alive');
         expect(world.entity_is_alive(child_id)).to_be(true, 'child alive');
         expect(world.entity_is_alive(grandchild_id)).to_be(true, 'grandchild alive');

         await world.entity_delete_direct(parent_id);

         expect(world.entity_is_alive(parent_id)).to_be(false, 'parent should be deleted');
         expect(world.entity_is_alive(child_id)).to_be(false, 'child should be deleted recursively');
         expect(world.entity_is_alive(grandchild_id)).to_be(false, 'grandchild should be deleted recursively');
      });

      it('should notify entity_parent_set event on change', async () => {
         const parent1 = await world.entity_create_direct();
         const parent2 = await world.entity_create_direct();
         const child = await world.entity_create_direct();

         SystemParentSetEventCollector.events = [];

         await world.entity_parent_set_direct(child, parent1);
         await world.update(Schedule.FixedUpdateFlush);
         await world.tick();
         await world.update(Schedule.FixedUpdateFlush);

         const event1 = SystemParentSetEventCollector.events.find(
            e => e.child_id === child
               && e.new_parent_id === parent1
         );

         expect(event1).to_be_defined('should fire 1st set event');
         expect(event1!.old_parent_id).to_be(undefined, 'event1 old parent match');

         SystemParentSetEventCollector.events = [];

         await world.entity_parent_set_direct(child, parent2);
         await world.update(Schedule.FixedUpdateFlush);
         await world.tick();
         await world.update(Schedule.FixedUpdateFlush);

         const event2 = SystemParentSetEventCollector.events.find(
            e => e.child_id === child
               && e.new_parent_id === parent2
         );

         expect(event2).to_be_defined('should fire 2nd set event');
         expect(event2!.old_parent_id).to_be(parent1, 'event2 old parent match');

         SystemParentSetEventCollector.events = [];

         await world.entity_parent_set_direct(child, undefined);
         await world.update(Schedule.FixedUpdateFlush);
         await world.tick();
         await world.update(Schedule.FixedUpdateFlush);

         const event3 = SystemParentSetEventCollector.events.find(
            e => e.child_id === child
               && e.new_parent_id == null
         );

         expect(event3).to_be_defined('should fire unset event');
         expect(event3!.old_parent_id).to_be(parent2, 'event3 old parent match');
      });
   });
}