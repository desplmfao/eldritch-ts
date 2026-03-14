'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/resource/filters.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, t } from '@eldritch-engine/type-utils/guerrero/markers';

import { World } from '@eldritch-engine/ecs-core/world';

import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import type { Res, Option, Or } from '@eldritch-engine/ecs-core/types/markers';
import { Resource } from '@eldritch-engine/ecs-core/types/resource';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class ResourceA extends Resource {
   value: t<u32> = 10;
}

@Reflectable()
export class ResourceB extends Resource {
   value: t<u32> = 20;
}

@Reflectable()
export class ResourceC extends Resource {
   value: t<u32> = 30;
}

export class ResourceFilterSystem extends System {
   last_opt_val?: number;
   last_or_val?: number;

   async update(
      opt_res: Option<Res<ResourceA>>,
      or_res: Or<Res<ResourceB>, Res<ResourceC>>
   ) {
      this.last_opt_val = opt_res?.value;
      this.last_or_val = or_res.value;
   }
}

export class TestPlugin extends Plugin {
   system = new ResourceFilterSystem();

   async build() {
      await this.scheduler.system_add(Schedule.FixedUpdate, this.system);

      return true;
   }
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('resource injection with Option and Or', () => {
      let world: World;
      let plugin: TestPlugin;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: { log_level: 2 }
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

      it('should inject undefined for Option<Res<T>> if resource is missing', async () => {
         await world.resource_add_direct([ResourceC, {}]);
         await world.update(Schedule.FixedUpdate);

         expect(plugin.system.last_opt_val).to_be_undefined('missing optional resource should be undefined');
      });

      it('should inject resource for Option<Res<T>> if it exists', async () => {
         await world.resource_add_direct([ResourceA, { value: 100 }]);
         await world.resource_add_direct([ResourceC, {}]);

         await world.update(Schedule.FixedUpdate);

         expect(plugin.system.last_opt_val).to_be(100, 'existing optional resource should be injected');
      });

      it('should inject left side of Or<Res<A>, Res<B>> if it exists', async () => {
         await world.resource_add_direct([ResourceB, { value: 200 }]);
         await world.resource_add_direct([ResourceC, { value: 300 }]);

         await world.update(Schedule.FixedUpdate);

         expect(plugin.system.last_or_val).to_be(200, 'primary (left) resource should be preferred');
      });

      it('should inject right side of Or<Res<A>, Res<B>> if left side is missing', async () => {
         await world.resource_add_direct([ResourceC, { value: 300 }]);

         await world.update(Schedule.FixedUpdate);

         expect(plugin.system.last_or_val).to_be(300, 'fallback (right) resource should be used');
      });
   });
}