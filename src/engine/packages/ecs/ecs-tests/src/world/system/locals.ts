'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/system/locals.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, f32 } from '@eldritch-engine/type-utils/guerrero/markers';
import type { Local } from '@eldritch-engine/ecs-core/types/markers';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';
import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { NULLPTR } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';
import type { IView } from '@eldritch-engine/type-utils/guerrero/index';

@Reflectable()
export class ScratchVec3 {
   x: t<f32> = 0;
   y: t<f32> = 0;
   z: t<f32> = 0;
}

export class TestSystem extends System {
   vec!: Local<ScratchVec3>;

   init_called = false;
   cleanup_called = false;

   override async initialize() {
      this.init_called = true;

      if (this.vec) {
         this.vec.x = 10;
      }

      return true;
   }

   async update() {
      this.vec.y += 1;
   }

   override async cleanup() {
      this.cleanup_called = true;

      return true;
   }
}

export class TestPlugin extends Plugin {
   system = new TestSystem();

   async build() {
      await this.scheduler.system_add(Schedule.FixedUpdate, this.system);

      return true;
   }
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('system local property injection', () => {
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
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('should automatically initialize Local properties', async () => {
         await world.initialize();

         const sys = plugin.system;
         expect(sys.vec).to_be_defined('guerrero view should be injected');

         // @ts-expect-error
         const view = sys.vec as IView;

         if (view.z_$allocator) {
            expect(view.z_$allocator).to_be_instance_of(TlsfAllocator);
            expect(view.z_$byte_offset).not.to_be(NULLPTR);
         }

         expect(sys.vec.x).to_be(10, 'initialization logic in initialize() worked');
      });

      it('should maintain state across updates', async () => {
         await world.initialize();
         await world.tick(Schedule.FixedUpdate);

         const sys = plugin.system;
         expect(sys.vec.y).to_be(1);

         await world.tick(Schedule.FixedUpdate);
         expect(sys.vec.y).to_be(2);
      });

      it('should free memory on cleanup', async () => {
         await world.initialize();
         const sys = plugin.system;

         // @ts-expect-error
         const view = sys.vec as IView;

         if (view?.z_$allocator) {
            const ptr = view.z_$byte_offset;

            await world.cleanup();

            expect(sys.cleanup_called).to_be(true);

            if (
               view.z_$allocator
               && view.z_$allocator.allocation_registry
            ) {
               expect(view.z_$allocator.allocation_registry.get_node(ptr)).to_be_undefined('memory should be freed and unregistered after cleanup');
            }
         }
      });
   });
}