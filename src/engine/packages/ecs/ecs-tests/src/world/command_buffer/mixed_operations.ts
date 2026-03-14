'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/command_buffer/mixed_operations.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, str } from '@eldritch-engine/type-utils/guerrero/markers';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { Component } from '@eldritch-engine/ecs-core/types/component';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class TagA extends Component {
   val: t<str> = 'a';
}

@Reflectable()
export class TagB extends Component {
   val: t<str> = 'b';
}

export async function make_test(storage_backend: IWorldStorageBackend) {
   describe('command buffer mixed operations ordering', () => {
      let world: World;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 5
            }
         });

         await world.add_plugins([
            new DefaultPlugins()
         ]);

         await world.initialize();
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('should prioritize entity delete over component add in same tick', async () => {
         const e = await world.entity_create_direct();

         world.component_add_multiple_defer(e, [[TagA, {}]]);
         world.entity_delete_defer(e);

         await world.update(Schedule.FixedUpdateFlush);

         expect(world.entity_is_alive(e)).to_be(false, 'entity should be dead');
      });

      it('should let the last component mutation win (add then remove)', async () => {
         const e = await world.entity_create_direct();

         world.component_add_multiple_defer(e, [[TagA, { val: 'added' }]]);
         world.component_remove_multiple_defer(e, [TagA]);

         await world.update(Schedule.FixedUpdateFlush);

         expect(world.component_has(e, TagA)).to_be(false, 'Remove should win over Add');
      });

      it('should let the last component mutation win (remove then add)', async () => {
         const e = await world.entity_spawn_direct({ components: [[TagA, { val: 'initial' }]] });

         world.component_remove_multiple_defer(e, [TagA]);
         world.component_add_multiple_defer(e, [[TagA, { val: 're-added' }]]);

         await world.update(Schedule.FixedUpdateFlush);

         expect(world.component_has(e, TagA)).to_be(true, 'add should win over Remove');
         const comp = world.component_get(e, TagA);
         expect(comp?.val).to_be('re-added');
      });
   });
}