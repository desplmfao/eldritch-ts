'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/resource/registration.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, u32, str } from '@eldritch-engine/type-utils/guerrero/markers';

import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import { Resource } from '@eldritch-engine/ecs-core/types/resource';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import type { EventReader } from '@eldritch-engine/ecs-core/types/markers';

import { ResourceCommandBuffer } from '@eldritch-engine/ecs-core/ecs/resources/command_buffer';
import { EventResourceAdded, EventResourceRemoved } from '@eldritch-engine/ecs-core/ecs/events/core_events';
import { DefaultPlugins, register_in_all_flush_schedules } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class ConfigResource extends Resource {
   difficulty: t<u32> = 1;
   server_name: t<str> = 'default_server';
}

export class ResourceEventCollector extends System {
   static added_events: EventResourceAdded[] = [];
   static removed_events: EventResourceRemoved[] = [];

   update(
      added: EventReader<EventResourceAdded>,
      removed: EventReader<EventResourceRemoved>
   ) {
      for (const event of added) {
         ResourceEventCollector.added_events.push(event);
      }

      for (const event of removed) {
         ResourceEventCollector.removed_events.push(event);
      }
   }
}

export class TestPlugin extends Plugin {
   async build() {
      await register_in_all_flush_schedules(
         this.scheduler,
         [
            new ResourceEventCollector()
         ]
      );

      return true;
   }
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('resource registration', () => {
      let world: World;
      let cmd_buffer: ResourceCommandBuffer;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 5
            }
         });

         await world.add_plugins([
            new DefaultPlugins(),
            //
            new TestPlugin()
         ]);

         await world.initialize();

         cmd_buffer = world.storage.get(ResourceCommandBuffer)!;
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('should add a resource directly with custom initialization values', async () => {
         ResourceEventCollector.added_events = [];
         ResourceEventCollector.removed_events = [];

         world.resource_add_direct([
            ConfigResource,
            {
               difficulty: 10,
               server_name: 'hardcore_server'
            }
         ]);

         const config = world.storage.get(ConfigResource)!;
         expect(config).to_be_defined('resource should exist in storage');
         expect(config?.difficulty).to_be(10, 'difficulty should match initializer');
         expect(config?.server_name).to_be('hardcore_server', 'name should match initializer');

         await world.update(Schedule.FixedUpdateFlush);
         expect(ResourceEventCollector.added_events.length).to_be(1, 'added event should fire');
         expect(ResourceEventCollector.added_events[0]!.resource).to_be(config, 'event should point to new resource');
         expect(ResourceEventCollector.added_events[0]!.overwritten_resource).to_be_undefined('no overwrite');
      });

      it('should use default values if initializer is partial', async () => {
         world.resource_add_direct([ConfigResource, { difficulty: 5 }]);

         const config = world.storage.get(ConfigResource)!;
         expect(config.difficulty).to_be(5, 'supplied value set');
         expect(config.server_name).to_be('default_server', 'default value preserved');
      });

      it('should overwrite an existing resource and fire correct events', async () => {
         world.resource_add_direct([ConfigResource, { difficulty: 1 }]);
         const first_instance = world.storage.get(ConfigResource)!;

         await world.update(Schedule.FixedFirstUpdate);
         await world.update(Schedule.FixedFirstUpdate);

         ResourceEventCollector.added_events = [];
         ResourceEventCollector.removed_events = [];

         world.resource_add_direct([ConfigResource, { difficulty: 999 }]);
         const second_instance = world.storage.get(ConfigResource)!;

         expect(second_instance).not.to_be(first_instance, 'should be a new instance');
         expect(second_instance.difficulty).to_be(999, 'new value set');

         await world.update(Schedule.FixedUpdateFlush);

         expect(ResourceEventCollector.removed_events.length).to_be(1, 'removal event should fire');
         expect(ResourceEventCollector.removed_events[0]!.resource).to_be(first_instance, 'should reference old instance');
         expect(ResourceEventCollector.removed_events[0]!.is_overwrite).to_be(true, 'is_overwrite flag should be true');

         expect(ResourceEventCollector.added_events.length).to_be(1, 'added event should fire');
         expect(ResourceEventCollector.added_events[0]!.resource).to_be(second_instance, 'should reference new instance');
         expect(ResourceEventCollector.added_events[0]!.overwritten_resource).to_be(first_instance, 'should link to overwritten instance');
      });

      it('should defer adding a resource', async () => {
         world.resource_add_defer([ConfigResource, { difficulty: 42 }]);

         expect(world.storage.has(ConfigResource)).to_be(false, 'should not be in storage immediately');
         const buffer = cmd_buffer.get_current_buffer();
         expect(buffer.add_resource_commands.length).to_be(1, 'should be in command buffer');

         await world.update(Schedule.FixedUpdateFlush);

         const config = world.storage.get(ConfigResource);
         expect(config).to_be_defined('should be in storage after flush');
         expect(config?.difficulty).to_be(42, 'value initialized correctly');
         expect(buffer.add_resource_commands.length).to_be(0, 'command buffer cleared');
      });
   });
}