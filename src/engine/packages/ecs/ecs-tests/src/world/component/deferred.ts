'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/component/deferred.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { World } from '@eldritch-engine/ecs-core/world';

import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import { Component } from '@eldritch-engine/ecs-core/types/component';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import type { EntityId } from '@eldritch-engine/ecs-core/types/entity';

import { ResourceCommandBuffer } from '@eldritch-engine/ecs-core/ecs/resources/command_buffer';

import { get_component_id } from '@eldritch-engine/ecs-core/registries';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class CompA extends Component { }

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('deferred component operations', () => {
      let world: World;

      let cmd_buffer: ResourceCommandBuffer;
      let entity_id: EntityId;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 2
            }
         });

         await world.add_plugin(new DefaultPlugins());
         await world.initialize();

         cmd_buffer = world.storage.get(ResourceCommandBuffer)!;
         entity_id = await world.entity_create_direct();
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('should defer adding a component', async () => {
         world.component_add_multiple_defer(entity_id, [[CompA, {}]]);

         expect(world.component_has(entity_id, CompA)).to_be(false, 'should not be added immediately');

         const buffer = cmd_buffer.get_current_buffer();
         const adds = buffer.component_adds.get(entity_id);

         expect(adds).to_be_defined('adds list should exist for entity');

         const id = get_component_id(CompA);
         const found = adds!.some(def => get_component_id(def[0]) === id);

         expect(found).to_be(true, 'should have Add mutation');

         await world.update(Schedule.LastStartupFlush);

         expect(world.component_has(entity_id, CompA)).to_be(true, 'should be added after flush');
         expect(buffer.component_adds.size).to_be(0, 'buffer should be cleared');
      });

      it('should defer removing a component', async () => {
         await world.component_add_multiple_direct(entity_id, [[CompA, {}]]);

         world.component_remove_multiple_defer(entity_id, [CompA]);

         expect(world.component_has(entity_id, CompA)).to_be(true, 'should not be removed immediately');

         const buffer = cmd_buffer.get_current_buffer();
         const removes = buffer.component_removes.get(entity_id);

         expect(removes).to_be_defined('removes list should exist for entity');

         const id = get_component_id(CompA);
         expect(removes!.includes(id)).to_be(true, 'should have Remove mutation');

         await world.update(Schedule.LastStartupFlush);

         expect(world.component_has(entity_id, CompA)).to_be(false, 'should be removed after flush');
         expect(buffer.component_removes.size).to_be(0, 'buffer should be cleared');
      });

      it('should cancel a deferred add with a deferred remove', async () => {
         world.component_add_multiple_defer(entity_id, [[CompA, {}]]);
         world.component_remove_multiple_defer(entity_id, [CompA]);

         const buffer = cmd_buffer.get_current_buffer();
         const adds = buffer.component_adds.get(entity_id);
         const removes = buffer.component_removes.get(entity_id);

         const id = get_component_id(CompA);

         const found_in_adds = adds
            ? adds.some((def) => get_component_id(def[0]) === id)
            : false;

         expect(found_in_adds).to_be(false, 'add should be cancelled');

         const found_in_removes = removes
            ? removes.includes(id) :
            false;

         expect(found_in_removes).to_be(true, 'remove should be present');

         await world.update(Schedule.LastStartupFlush);

         expect(world.component_has(entity_id, CompA)).to_be(false, 'component should not exist');
      });

      it('should cancel a deferred remove with a deferred add', async () => {
         await world.component_add_multiple_direct(entity_id, [[CompA, {}]]);

         world.component_remove_multiple_defer(entity_id, [CompA]);
         world.component_add_multiple_defer(entity_id, [[CompA, {}]]);

         const buffer = cmd_buffer.get_current_buffer();
         const adds = buffer.component_adds.get(entity_id);
         const removes = buffer.component_removes.get(entity_id);

         const id = get_component_id(CompA);

         const found_in_removes = removes
            ? removes.includes(id)
            : false;

         expect(found_in_removes).to_be(false, 'remove should be cancelled');

         const found_in_adds = adds
            ? adds.some((def) => get_component_id(def[0]) === id)
            : false;

         expect(found_in_adds).to_be(true, 'add should be present');

         await world.update(Schedule.LastStartupFlush);

         expect(world.component_has(entity_id, CompA)).to_be(true, 'component should exist');
      });
   });
}