'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/event/isolation.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import type { EventReader, EventWriter } from '@eldritch-engine/ecs-core/types/markers';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import { Schedule, TickGroup } from '@eldritch-engine/ecs-core/types/schedule';
import { Event } from '@eldritch-engine/ecs-core/types/event';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class TestEvent extends Event {
}

export class FixedSender extends System {
   update(w: EventWriter<TestEvent>) {
      w.send({});
   }
}

export class RenderSender extends System {
   update(w: EventWriter<TestEvent>) {
      w.send({});
   }
}

export class FixedReader extends System {
   count = 0;

   update(r: EventReader<TestEvent>) {
      this.count = 0;

      for (const _ of r) {
         this.count++;
      }
   }
}

export class RenderReader extends System {
   count = 0;

   update(r: EventReader<TestEvent>) {
      this.count = 0;

      for (const _ of r) {
         this.count++;
      }
   }
}

export class IsolationPlugin extends Plugin {
   fixed_sender = new FixedSender();
   fixed_reader = new FixedReader();
   render_sender = new RenderSender();
   render_reader = new RenderReader();

   async build() {
      await this.scheduler.system_add_multiple([
         [Schedule.FixedUpdate, this.fixed_sender],
         [Schedule.FixedUpdate, this.fixed_reader],
         //
         [Schedule.RenderUpdate, this.render_sender],
         [Schedule.RenderUpdate, this.render_reader]
      ]);

      return true;
   }
}

export async function make_test(storage_backend: IWorldStorageBackend) {
   describe('event channel isolation', () => {
      let world: World;
      let plugin: IsolationPlugin;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 5
            }
         });

         plugin = new IsolationPlugin();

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

      it('should isolate fixed events from render readers', async () => {
         await world.tick(TickGroup.Fixed);
         await world.tick(TickGroup.Render, 0.1);

         expect(plugin.render_reader.count).to_be(0, 'RenderReader should not see fixed events (initial tick)');
      });

      it('should allow flow within same channel', async () => {
         await world.tick(TickGroup.Fixed);
         await world.tick(TickGroup.Fixed);

         expect(plugin.fixed_reader.count).to_be(1, 'FixedReader should see fixed events from prev tick');
      });
   });
}