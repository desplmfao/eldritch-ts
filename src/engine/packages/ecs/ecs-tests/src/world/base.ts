'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/base.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import { Storage } from '@eldritch-engine/ecs-core/storage';

import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { ResourceLoopControl } from '@eldritch-engine/ecs-core/ecs/resources/loop_control';
import { ResourceCommandBuffer } from '@eldritch-engine/ecs-core/ecs/resources/command_buffer';

import {
   ResourceEntitiesDeleted,
   ResourceComponentEntities,
   ResourceWorldTick,
} from '@eldritch-engine/ecs-core/ecs/resources/core';

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('base initialization', () => {
      let world: World;

      before_each(() => {
         world = new World({
            storage_backend
         });
      });

      it('should create a new world instance', () => {
         expect(world).to_be_instance_of(World);
      });

      it('should have a storage instance', () => {
         expect(world.storage).to_be_instance_of(Storage);
      });

      it('should not be initialized by default', () => {
         expect(world.initialized).to_be(false);
      });

      it('should have an id generator', () => {
         expect(world.id_generator).to_be_defined();
         expect(world.id_generator.next().value).to_be(1);
      });

      it('should initialize default core resources', () => {
         expect(world.storage.get(ResourceEntitiesDeleted)).to_be_instance_of(ResourceEntitiesDeleted);
         expect(world.storage.get(ResourceComponentEntities)).to_be_instance_of(ResourceComponentEntities);
         expect(world.storage.get(ResourceWorldTick)).to_be_instance_of(ResourceWorldTick);
         expect(world.storage.get(ResourceLoopControl)).to_be_instance_of(ResourceLoopControl);
      });

      it('should initialize a command buffer', () => {
         expect(world.storage.get(ResourceCommandBuffer)).to_be_instance_of(ResourceCommandBuffer);
      });
   });
}