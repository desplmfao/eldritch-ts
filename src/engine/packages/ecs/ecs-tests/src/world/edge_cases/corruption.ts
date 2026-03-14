'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/edge_cases/corruption.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, str } from '@eldritch-engine/type-utils/guerrero/markers';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { Component } from '@eldritch-engine/ecs-core/types/component';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class TestComp extends Component {
   value: t<str> = 'test';
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('integrity edge cases', () => {
      let world: World;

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
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('should not return undefined components in view after entity deletion and archetype cleanup', async () => {
         const e1 = await world.entity_spawn_direct({
            components: [
               [TestComp, { value: 'e1' }]
            ]
         });

         const e2 = await world.entity_spawn_direct({
            components: [
               [TestComp, { value: 'e2' }]
            ]
         });

         let count = 0;

         for (const [, [comp]] of world.component_view<[typeof TestComp]>([TestComp])) {
            count++;

            expect(comp).to_be_defined();
         }

         expect(count).to_be(2);

         await world.entity_delete_direct(e1);

         count = 0;

         for (const [, [comp]] of world.component_view<[typeof TestComp]>([TestComp])) {
            count++;

            expect(comp).to_be_defined();
            expect(comp.value).to_be('e2');
         }

         expect(count).to_be(1);

         await world.entity_delete_direct(e2);

         count = 0;

         for (const [id, [comp]] of world.component_view<[typeof TestComp]>([TestComp])) {
            count++;

            if (!comp) {
               throw new Error(`component undefined for entity '${id}'`);
            }
         }

         expect(count).to_be(0);

         const e3 = await world.entity_spawn_direct({
            components: [
               [TestComp, { value: 'e3' }]
            ]
         });

         count = 0;

         for (const [, [comp]] of world.component_view<[typeof TestComp]>([TestComp])) {
            count++;

            expect(comp).to_be_defined();
            expect(comp.value).to_be('e3');
         }

         expect(count).to_be(1);
      });
   });
}