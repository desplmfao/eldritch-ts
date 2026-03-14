'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/parts/system_ordering_complex.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { System } from '@eldritch-engine/ecs-core/types/system';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import { ALL_SYSTEM_TYPES, get_system_id } from '@eldritch-engine/ecs-core/registries';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

export let execution_log: string[] = [];

export class BaseSystem extends System {
   name: string;

   constructor(name: string) {
      super();

      this.name = name;
   }

   async update() {
      execution_log.push(this.name);
   }
}

export class SysA extends BaseSystem {
   constructor() {
      super('A');
   }
}

export class SysB extends BaseSystem {
   override dependencies = {
      systems: [SysA]
   };

   constructor() {
      super('B');
   }
}

export class SysC extends BaseSystem {
   override dependencies = {
      systems: [SysA]
   };

   constructor() {
      super('C');
   }
}

export class SysD extends BaseSystem {
   override dependencies = {
      systems: [SysB, SysC]
   };

   constructor() {
      super('D');
   }
}

export class SysE extends BaseSystem {
   constructor() {
      super('E');
   }
}

export class SysF extends BaseSystem {
   override dependencies = {
      systems: [SysE]
   };

   constructor() {
      super('F');
   }
}

export class ComplexPlugin extends Plugin {
   async build() {
      await this.scheduler.system_add_multiple([
         [Schedule.FixedUpdate, new SysA()],
         [Schedule.FixedUpdate, new SysB()],
         [Schedule.FixedUpdate, new SysC()],
         [Schedule.FixedUpdate, new SysD()],
         [Schedule.FixedUpdate, new SysE()],
         [Schedule.FixedUpdate, new SysF()]
      ]);

      return true;
   }
}

export async function make_test(storage_backend: IWorldStorageBackend) {
   describe('complex system ordering (dag)', () => {
      let world: World;

      before_each(async () => {
         execution_log = [];

         world = new World({
            storage_backend,
            logger_options: {
               log_level: 4
            }
         });

         await world.add_plugins([
            new DefaultPlugins(),
            //
            new ComplexPlugin()
         ]);

         await world.initialize();
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('should resolve correctly', async () => {
         await world.tick(Schedule.FixedUpdate);

         const idxA = execution_log.indexOf('A');
         const idxB = execution_log.indexOf('B');
         const idxC = execution_log.indexOf('C');
         const idxD = execution_log.indexOf('D');

         expect(idxA).to_be_less_than(idxB, 'A before B');
         expect(idxA).to_be_less_than(idxC, 'A before C');
         expect(idxB).to_be_less_than(idxD, 'B before D');
         expect(idxC).to_be_less_than(idxD, 'C before D');

         const idxE = execution_log.indexOf('E');
         const idxF = execution_log.indexOf('F');

         expect(idxE).to_be_less_than(idxF, 'E before F');
      });
   });
}