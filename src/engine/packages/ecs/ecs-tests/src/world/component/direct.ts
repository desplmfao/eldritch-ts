'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/component/direct.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, str, u32, bool } from '@eldritch-engine/type-utils/guerrero/markers';

import { World } from '@eldritch-engine/ecs-core/world';

import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import { Component } from '@eldritch-engine/ecs-core/types/component';
import type { EntityId } from '@eldritch-engine/ecs-core/types/entity';

@Reflectable()
export class CompA extends Component {
   value: t<str> = 'A';
}

@Reflectable()
export class CompB extends Component {
   override dependencies = {
      components: [CompA]
   };

   count: t<u32> = 0;
}

@Reflectable()
export class CompC extends Component {
   active: t<bool> = true;
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('direct component operations', () => {
      let world: World;
      let entity_id: EntityId;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 2
            }
         });

         entity_id = await world.entity_create_direct();
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('should add a single component to an entity', async () => {
         const success = await world.component_add_multiple_direct(entity_id, [[CompA, {}]]);

         expect(success).to_be(true, 'add should return true for success');
         expect(world.component_has(entity_id, CompA)).to_be(true, 'component should be present');
      });

      it('should add multiple components to an entity', async () => {
         await world.component_add_multiple_direct(entity_id, [[CompA, {}], [CompC, {}]]);

         expect(world.component_has(entity_id, CompA)).to_be(true, 'CompA present');
         expect(world.component_has(entity_id, CompC)).to_be(true, 'CompC present');
      });

      it('should overwrite an existing component', async () => {
         await world.component_add_multiple_direct(entity_id, [[CompA, { value: 'initial' }]]);

         let comp_a = world.component_get(entity_id, CompA);
         expect(comp_a?.value).to_be('initial', 'initial value set');

         await world.component_add_multiple_direct(entity_id, [[CompA, { value: 'overwritten' }]]);
         comp_a = world.component_get(entity_id, CompA);
         expect(comp_a?.value).to_be('overwritten', 'value updated after overwrite');
      });

      it('should remove a component from an entity', async () => {
         await world.component_add_multiple_direct(entity_id, [[CompA, {}]]);

         const success = await world.component_remove_multiple_direct(entity_id, [CompA]);

         expect(success).to_be(true, 'remove should return true');
         expect(world.component_has(entity_id, CompA)).to_be(false, 'component should be gone');
      });

      it('should not fail when removing a non-existent component', async () => {
         const success = await world.component_remove_multiple_direct(entity_id, [CompA]);

         expect(success).to_be(false, 'remove should return false if nothing changed');
      });

      it('should validate and add a component with dependencies', async () => {
         await world.component_add_multiple_direct(entity_id, [[CompA, {}]]);

         const success = await world.component_add_multiple_direct(entity_id, [[CompB, {}]]);

         expect(success).to_be(true, 'add dependent component should succeed');
         expect(world.component_has(entity_id, CompB)).to_be(true, 'dependent component present');
      });

      /// #if IS_SAFETY_ENABLED
      it('should throw when adding a component with unmet dependencies', async () => {
         const add_comp_b = world.component_add_multiple_direct(entity_id, [[CompB, {}]]);

         expect(add_comp_b).rejects.to_throw(
            new RegExp(`entity '${entity_id}': validation failed adding component '${CompB.name}'`),
            'should enforce dependencies'
         );
      });

      it('should throw when removing a component that another component depends on', async () => {
         await world.component_add_multiple_direct(entity_id, [[CompA, {}], [CompB, {}]]);

         const remove_comp_a = world.component_remove_multiple_direct(entity_id, [CompA]);

         expect(remove_comp_a).rejects.to_throw(
            `entity '${entity_id}': cannot remove component '${CompA.name}'. component '${CompB.name}' depends on it and is not being removed simultaneously`,
            'should prevent breaking dependencies'
         );
      });
      /// #endif

      it('should succeed removing components when dependencies are also removed', async () => {
         await world.component_add_multiple_direct(entity_id, [[CompA, {}], [CompB, {}]]);

         const success = await world.component_remove_multiple_direct(entity_id, [CompA, CompB]);

         expect(success).to_be(true, 'simultaneous removal should succeed');
         expect(world.component_has(entity_id, CompA)).to_be(false, 'CompA gone');
         expect(world.component_has(entity_id, CompB)).to_be(false, 'CompB gone');
      });
   });
}