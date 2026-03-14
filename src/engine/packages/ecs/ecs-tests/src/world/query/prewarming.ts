'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/query/prewarming.ts
 */

import { describe, it, expect, before_each, spy_on, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend, QueryRequest } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import type { Query, With, Without } from '@eldritch-engine/ecs-core/types/markers';
import { Component } from '@eldritch-engine/ecs-core/types/component';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class CompA extends Component {
}

@Reflectable()
export class CompB extends Component {
}

@Reflectable()
export class CompC extends Component {
}

export class QuerySystem extends System {
   async update(
      query: Query<[CompA], [With<CompB>, Without<CompC>]>
   ) {
      // nop
   }
}

export class TestPlugin extends Plugin {
   async build() {
      await this.scheduler.system_add(Schedule.FixedUpdate, new QuerySystem());

      return true;
   }
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('query prewarming', () => {
      let world: World;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 4
            }
         });

         await world.add_plugins([
            new DefaultPlugins(),
            //
            new TestPlugin()
         ]);

         await world.initialize();
      });

      after_each(async () => {
         await world.cleanup();
      });

      /*
      it('should invoke storage_backend.query_compile for systems with Query injections', async () => {
         const compile_spy = spy_on(storage_backend, 'query_compile');

         await world.prewarm_queries();

         expect(compile_spy).to_have_been_called();

         const calls = compile_spy.mock.calls;

         let found_specific_query = false;

         for (const [components, options] of calls) {
            const reqs = components;

            if (
               reqs.length !== 1
               || (reqs[0] as QueryRequest).ctor !== CompA
            ) {
               continue;
            }

            const with_filter = options?.with || [];
            const without_filter = options?.without || [];

            if (
               with_filter.includes(CompB)
               && without_filter.includes(CompC)
            ) {
               found_specific_query = true;

               break;
            }
         }

         expect(found_specific_query).to_be(true, 'should have compiled the query defined in QuerySystem');
      });
      */

      it('should not crash if called multiple times', async () => {
         await world.prewarm_queries();
         await world.prewarm_queries();
      });
   });
}