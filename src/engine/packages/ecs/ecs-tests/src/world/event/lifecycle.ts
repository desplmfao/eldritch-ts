'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/event/lifecycle.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, u32 } from '@eldritch-engine/type-utils/guerrero/markers';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import type { EventWriter, EventReader } from '@eldritch-engine/ecs-core/types/markers';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Event } from '@eldritch-engine/ecs-core/types/event';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class MyEvent extends Event {
   value: t<u32> = 0;
}

export class SenderSystem extends System {
   update(writer: EventWriter<MyEvent>) {
      writer.send({ value: 1 });
      writer.send({ value: 2 });
   }
}

export class ReaderSystemA extends System {
   received_sum = 0;

   update(reader: EventReader<MyEvent>) {
      this.received_sum = 0;

      for (const event of reader) {
         this.received_sum += event.value;
      }
   }
}

export class ReaderSystemB extends System {
   received_count = 0;

   update(reader: EventReader<MyEvent>) {
      this.received_count = 0;

      for (const _ of reader) {
         this.received_count++;
      }
   }
}

export class TestPlugin extends Plugin {
   sender = new SenderSystem();
   readerA = new ReaderSystemA();
   readerB = new ReaderSystemB();

   async build() {
      await this.scheduler.system_add(Schedule.FixedUpdate, this.sender);
      await this.scheduler.system_add(Schedule.FixedUpdate, this.readerA);
      await this.scheduler.system_add(Schedule.FixedUpdate, this.readerB);

      return true;
   }
}

export async function make_test(storage_backend: IWorldStorageBackend) {
   describe('event lifecycle & distribution', () => {
      let world: World;
      let plugin: TestPlugin;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 5
            }
         });

         plugin = new TestPlugin();

         await world.add_plugins([
            new DefaultPlugins(),
            //
            plugin
         ]);

         await world.initialize();
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('should distribute events to multiple readers independently', async () => {
         await world.tick();

         expect(plugin.readerA.received_sum).to_be(0, 'reader A should start with 0 sum (events pending flush/cycle)');
         expect(plugin.readerB.received_count).to_be(0, 'reader B should start with 0 count (events pending flush/cycle)');

         await world.tick();

         expect(plugin.readerA.received_sum).to_be(3, 'reader A should calculate sum of events (1+2)');
         expect(plugin.readerB.received_count).to_be(2, 'reader B should count 2 events');
      });

      it('should clear events after one cycle', async () => {
         await world.tick();

         await world.tick();
         expect(plugin.readerB.received_count).to_be(2, 'reader B should receive initial batch');

         plugin.sender.run_if(() => false);
         world.master_scheduler.dirty_schedules.add(Schedule.FixedUpdate);

         await world.tick();
         expect(plugin.readerB.received_count).to_be(2, 'reader B should still receive the batch from the previous tick (double buffer)');

         await world.tick();
         expect(plugin.readerB.received_count).to_be(0, 'reader B should see no events after sender stops and buffer cycles out');
      });
   });
}