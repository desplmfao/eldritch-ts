'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/features/collaring/base.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { World } from '@eldritch-engine/ecs-core/world';

import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import { Component } from '@eldritch-engine/ecs-core/types/component';
import type { EntityId } from '@eldritch-engine/ecs-core/types/entity';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import { ComponentTag } from '@eldritch-engine/ecs-core/ecs/components/collaring/tag';
import { ComponentCollar } from '@eldritch-engine/ecs-core/ecs/components/collaring/collar';

import { get_component_id } from '@eldritch-engine/ecs-core/registries';
import { dump_view } from '@eldritch-engine/guerrero-core/utils/debug';

@Reflectable()
export class MyTagA extends ComponentTag { }

@Reflectable()
export class MyTagB extends ComponentTag { }

@Reflectable()
export class MyTagC extends ComponentTag { }

@Reflectable()
export class NonTagComponent extends Component { }

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('world - collaring and tagging system', () => {
      let world: World;
      let entity_id: EntityId;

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

         entity_id = await world.entity_create_direct();
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('should add a tag name to the collar when a tag component is added', async () => {
         await world.component_add_multiple_direct(entity_id, [[ComponentCollar, {}]]);
         await world.component_add_multiple_direct(entity_id, [[MyTagA, {}]]);

         await world.tick();

         const collar = world.component_get(entity_id, ComponentCollar);
         expect(collar).to_be_defined('collar component should exist');
         expect(collar?.associated_tag_ids).to_equal([get_component_id(MyTagA)], 'tag name should be added to collar list');
      });

      it('should not modify the collar if a non-tag component is added', async () => {
         await world.component_add_multiple_direct(entity_id, [[ComponentCollar, {}]]);
         await world.component_add_multiple_direct(entity_id, [[NonTagComponent, {}]]);

         await world.tick();

         const collar = world.component_get(entity_id, ComponentCollar);
         expect(collar).to_be_defined('collar exists');
         expect(collar?.associated_tag_ids).to_equal([], 'collar list should remain empty for non-tag component');
      });

      it('should do nothing if a tag is added to an entity without a collar', async () => {
         await world.component_add_multiple_direct(entity_id, [[MyTagA, {}]]);
         await world.tick();

         expect(world.component_has(entity_id, MyTagA)).to_be(true, 'tag component should still be added to entity');
      });

      it('should add multiple tag names to the collar and keep them sorted', async () => {
         await world.component_add_multiple_direct(entity_id, [[ComponentCollar, {}]]);

         await world.component_add_multiple_direct(entity_id, [[MyTagC, {}]]);
         await world.component_add_multiple_direct(entity_id, [[MyTagA, {}]]);
         await world.component_add_multiple_direct(entity_id, [[MyTagB, {}]]);

         await world.tick();

         const collar = world.component_get(entity_id, ComponentCollar);
         expect(collar).to_be_defined('collar exists');
         const expected = [get_component_id(MyTagC), get_component_id(MyTagA), get_component_id(MyTagB)];
         expect(collar?.associated_tag_ids).to_equal(expected, 'collar list should contain all tags');
      });

      it('should remove a tag name from the collar when a tag component is removed', async () => {
         await world.component_add_multiple_direct(entity_id, [[ComponentCollar, {}]]);
         await world.component_add_multiple_direct(entity_id, [[MyTagA, {}], [MyTagB, {}]]);
         await world.tick();

         let collar = world.component_get(entity_id, ComponentCollar);
         // not strict check here as order might vary if we don't sort in test setup expectation, but implementation sorts
         expect(collar?.associated_tag_ids.length).to_be(2, 'sanity check: tags present');

         await world.component_remove_multiple_direct(entity_id, [MyTagA]);
         await world.tick();

         collar = world.component_get(entity_id, ComponentCollar);
         expect(collar).to_be_defined('collar should persist');
         expect(collar?.associated_tag_ids).to_equal([get_component_id(MyTagB)], 'removed tag should be gone from collar list');
      });

      it('should handle removing a tag that is not on the collar', async () => {
         await world.component_add_multiple_direct(entity_id, [[ComponentCollar, {}]]);
         await world.component_add_multiple_direct(entity_id, [[MyTagB, {}]]);
         await world.tick();

         await world.component_remove_multiple_direct(entity_id, [MyTagA]);
         await world.tick();

         const collar = world.component_get(entity_id, ComponentCollar);
         expect(collar).to_be_defined('collar exists');
         expect(collar?.associated_tag_ids).to_equal([get_component_id(MyTagB)], 'collar list should remain unchanged if tag was not present');
      });

      it('should not add a duplicate tag name to the collar', async () => {
         await world.component_add_multiple_direct(entity_id, [[ComponentCollar, {}]]);
         await world.component_add_multiple_direct(entity_id, [[MyTagA, {}]]);

         await world.update(Schedule.FixedUpdateFlush);

         await world.component_add_multiple_direct(entity_id, [[MyTagA, {}]]);

         await world.update(Schedule.FixedUpdateFlush);
         await world.tick();

         const collar = world.component_get(entity_id, ComponentCollar);
         expect(collar).to_be_defined('collar exists');
         expect(collar?.associated_tag_ids).to_have_length(1, 'collar should not contain duplicates');
         expect(collar?.associated_tag_ids).to_equal([get_component_id(MyTagA)], 'collar list content check');
      });

      it('should not modify the collar when a non-tag component is removed', async () => {
         await world.component_add_multiple_direct(entity_id, [[ComponentCollar, {}]]);
         await world.component_add_multiple_direct(entity_id, [[MyTagA, {}], [NonTagComponent, {}]]);
         await world.tick();

         let collar = world.component_get(entity_id, ComponentCollar);
         expect(collar?.associated_tag_ids).to_equal([get_component_id(MyTagA)], 'sanity check: collar has tag');

         await world.component_remove_multiple_direct(entity_id, [NonTagComponent]);
         await world.tick();

         collar = world.component_get(entity_id, ComponentCollar);
         expect(collar).to_be_defined('collar exists');
         expect(collar?.associated_tag_ids).to_equal([get_component_id(MyTagA)], 'collar list should remain unchanged when non-tag is removed');
      });
   });
}