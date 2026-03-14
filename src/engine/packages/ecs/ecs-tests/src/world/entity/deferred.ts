'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/entity/deferred.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { World } from '@eldritch-engine/ecs-core/world';

import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import { ResourceCommandBuffer } from '@eldritch-engine/ecs-core/ecs/resources/command_buffer';

import { ComponentTag } from '@eldritch-engine/ecs-core/ecs/components/collaring/tag';

@Reflectable()
export class CompA extends ComponentTag { }

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('deferred entity operations', () => {
      let world: World;
      let cmd_buffer: ResourceCommandBuffer;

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

         cmd_buffer = world.storage.get(ResourceCommandBuffer)!;
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('should defer spawning an entity and create it after flushing', async () => {
         world.entity_spawn_defer({
            components: [
               [CompA, {}]
            ]
         });

         const buffer = cmd_buffer.get_current_buffer();
         expect(buffer.spawn_definitions.length).to_be(1, 'spawn def should be buffered');

         let found = world.entity_find_direct([CompA]);
         expect(found).to_be_undefined('entity should not exist before flush');

         await world.update(Schedule.LastStartupFlush);

         expect(buffer.spawn_definitions.length).to_be(0, 'buffer should be empty after flush');
         found = world.entity_find_direct([CompA]);
         expect(found).to_be_defined('entity should be found after flush');
         expect(world.entity_is_alive(found!)).to_be(true, 'entity should be alive');
      });

      it('should defer deleting an entity and remove it after flushing', async () => {
         const entity_id = await world.entity_create_direct();
         expect(world.entity_is_alive(entity_id)).to_be(true, 'entity should be alive initially');

         world.entity_delete_defer(entity_id);
         const buffer = cmd_buffer.get_current_buffer();
         expect(buffer.delete_entity_commands.has(entity_id)).to_be(true, 'delete command should be buffered');
         expect(world.entity_is_alive(entity_id)).to_be(true, 'entity should still be alive before flush');

         await world.update(Schedule.LastStartupFlush);

         expect(buffer.delete_entity_commands.size).to_be(0, 'buffer should be empty after flush');
         expect(world.entity_is_alive(entity_id)).to_be(false, 'entity should be dead after flush');
      });

      it('should cancel pending component adds if entity is deferred for deletion', async () => {
         const entity_id = await world.entity_create_direct();

         world.component_add_multiple_defer(entity_id, [[CompA, {}]]);
         const buffer = cmd_buffer.get_current_buffer();
         expect(buffer.component_adds.has(entity_id)).to_be(true, 'add component command should be buffered');

         world.entity_delete_defer(entity_id);
         expect(buffer.delete_entity_commands.has(entity_id)).to_be(true, 'delete command should be buffered');
         expect(buffer.component_adds.has(entity_id)).to_be(false, 'add component command should be cancelled');

         await world.update(Schedule.LastStartupFlush);

         expect(world.entity_is_alive(entity_id)).to_be(false, 'entity should be dead');
      });
   });
}