'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/resource/removal.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, t } from '@eldritch-engine/type-utils/guerrero/markers';

import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import { Resource } from '@eldritch-engine/ecs-core/types/resource';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';

import { ResourceCommandBuffer } from '@eldritch-engine/ecs-core/ecs/resources/command_buffer';
import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class TempResource extends Resource {
   value: t<u32> = 100;
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('resource removal', () => {
      let world: World;
      let cmd_buffer: ResourceCommandBuffer;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: { log_level: 2 }
         });

         await world.add_plugin(new DefaultPlugins());
         await world.initialize();

         cmd_buffer = world.storage.get(ResourceCommandBuffer)!;
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('should remove a resource directly', async () => {
         await world.resource_add_direct([TempResource, {}]);
         expect(world.storage.has(TempResource)).to_be(true, 'sanity check: added');

         const result = world.resource_remove_direct(TempResource);
         expect(result).to_be(true, 'direct remove should return true for success');
         expect(world.storage.has(TempResource)).to_be(false, 'resource should be gone from storage');
      });

      it('should return false when removing a non-existent resource directly', () => {
         const result = world.resource_remove_direct(TempResource);
         expect(result).to_be(false, 'should return false if resource not found');
      });

      it('should defer removing a resource', async () => {
         await world.resource_add_direct([TempResource, {}]);

         world.resource_remove_defer(TempResource);
         expect(world.storage.has(TempResource)).to_be(true, 'should not be removed immediately');
         const buffer = cmd_buffer.get_current_buffer();
         expect(buffer.remove_resource_commands.has(TempResource)).to_be(true, 'removal command buffered');

         await world.update(Schedule.FixedUpdateFlush);

         expect(world.storage.has(TempResource)).to_be(false, 'removed after flush');
         expect(buffer.remove_resource_commands.size).to_be(0, 'buffer cleared');
      });

      it('should cancel a deferred add with a deferred remove in the same batch', async () => {
         world.resource_add_defer([TempResource, { value: 99 }]);
         world.resource_remove_defer(TempResource);

         const buffer = cmd_buffer.get_current_buffer();
         expect(buffer.add_resource_commands.length).to_be(0, 'pending add should be cancelled');
         expect(buffer.remove_resource_commands.has(TempResource)).to_be(true, 'remove command persists');

         await world.update(Schedule.FixedUpdateFlush);
         expect(world.storage.has(TempResource)).to_be(false);
      });
   });
}