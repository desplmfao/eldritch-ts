'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/input/input-core-tests/src/input_subtick_latency.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import { PluginInputCore } from '@eldritch-engine/plugin-input-core/ecs/plugin';
import { ResourceInputMap } from '@eldritch-engine/plugin-input-core/ecs/resources/input_map';
import { ResourceRawInput } from '@eldritch-engine/plugin-input-core/ecs/resources/raw_input';
import { ResourceActionState } from '@eldritch-engine/plugin-input-core/ecs/resources/action_state';

import { PhysicalKey } from '@eldritch-engine/plugin-input-core/types/physical_keys';
import { DEVICE_ID_KEYBOARD } from '@eldritch-engine/plugin-input-core/types/device';

import { input_map_bind_button } from '@eldritch-engine/plugin-input-core/logic/input_map';
import { action_state_pressed } from '@eldritch-engine/plugin-input-core/logic/action_state';

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('input subtick latency and desync', () => {
      let world: World;

      let raw_input: ResourceRawInput;
      let action_state: ResourceActionState;
      let input_map: ResourceInputMap;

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
            new PluginInputCore()
         ]);

         await world.initialize();

         raw_input = world.storage.get(ResourceRawInput)!;
         action_state = world.storage.get(ResourceActionState)!;
         input_map = world.storage.get(ResourceInputMap)!;
      });

      it('should update action state immediately within a Subtick when a raw event is pushed', async () => {
         const ACTION_JUMP = 'Jump';

         input_map_bind_button(input_map, ACTION_JUMP, PhysicalKey.KeySpace);

         raw_input.events.push({
            physical_input: PhysicalKey.KeySpace,
            pressed: true,
            value: 1.0,
            timestamp: performance.now(),
            device_id: DEVICE_ID_KEYBOARD
         });

         expect(action_state_pressed(action_state, ACTION_JUMP, DEVICE_ID_KEYBOARD)).to_be(false, 'state should be stale before tick');

         await world.tick(Schedule.Subtick);

         expect(action_state_pressed(action_state, ACTION_JUMP, DEVICE_ID_KEYBOARD)).to_be(true, 'state should be updated inside subtick');
      });
   });
}