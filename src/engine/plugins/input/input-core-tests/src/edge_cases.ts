'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/input/input-core-tests/src/edge_cases.ts
 */

import { describe, it, expect, before_each, after_each, spy_on, type Mock } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { Schedule, TickGroup } from '@eldritch-engine/ecs-core/types/schedule';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import { PluginInputCore } from '@eldritch-engine/plugin-input-core/ecs/plugin';

import { ResourceRawInput } from '@eldritch-engine/plugin-input-core/ecs/resources/raw_input';
import { ResourceActionState } from '@eldritch-engine/plugin-input-core/ecs/resources/action_state';

import { PhysicalKey } from '@eldritch-engine/plugin-input-core/types/physical_keys';
import { DEVICE_ID_KEYBOARD } from '@eldritch-engine/plugin-input-core/types/device';

import { action_state_pressed, action_state_axis_pair } from '@eldritch-engine/plugin-input-core/logic/action_state';
export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('input plugin edge cases', () => {
      let world: World;

      let raw_input: ResourceRawInput;
      let action_state: ResourceActionState;
      let mock_time = 1000;
      let perf_spy: Mock<any>;

      before_each(async () => {

         mock_time = 1000;
         perf_spy = spy_on(performance, 'now').mock_implementation(() => mock_time);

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
      });

      after_each(() => {
         if (perf_spy) {
            perf_spy.mock.restore();
         }
      });

      const tick = async () => {
         await world.update(Schedule.RenderFirstUpdate);

         // @ts-expect-error
         raw_input.events.length = 0;
      };

      const press = (key: PhysicalKey) => {
         raw_input.events.push({
            physical_input: key,
            pressed: true,
            value: 1.0,
            timestamp: mock_time,
            device_id: DEVICE_ID_KEYBOARD
         });
      };

      const release = (key: PhysicalKey) => {
         raw_input.events.push({
            physical_input: key,
            pressed: false,
            value: 0.0,
            timestamp: mock_time,
            device_id: DEVICE_ID_KEYBOARD
         });
      };

      it('chords should suppress single key bindings', async () => {
         const ACTION_CROUCH = 'Crouch';
         const ACTION_SAVE = 'Save';

         world.input.bind_button(ACTION_CROUCH, PhysicalKey.KeyS);
         world.input.bind_chord(ACTION_SAVE, [PhysicalKey.KeyControlLeft, PhysicalKey.KeyS]);

         press(PhysicalKey.KeyControlLeft);
         await tick();
         expect(action_state_pressed(action_state, ACTION_SAVE, DEVICE_ID_KEYBOARD)).to_be(false);

         press(PhysicalKey.KeyS);
         await tick();

         expect(action_state_pressed(action_state, ACTION_SAVE, DEVICE_ID_KEYBOARD)).to_be(true, 'chord active');
         expect(action_state_pressed(action_state, ACTION_CROUCH, DEVICE_ID_KEYBOARD)).to_be(false, 'single key suppressed');
      });

      it('releasing chord modifier should NOT trigger the suppressed single key (ghost prevention)', async () => {
         const ACTION_MELEE = 'Melee';
         const ACTION_FLASHLIGHT = 'Flashlight';

         world.input.bind_button(ACTION_MELEE, PhysicalKey.KeyF);
         world.input.bind_chord(ACTION_FLASHLIGHT, [PhysicalKey.KeyShiftLeft, PhysicalKey.KeyF]);

         press(PhysicalKey.KeyShiftLeft);
         press(PhysicalKey.KeyF);
         await tick();

         expect(action_state_pressed(action_state, ACTION_FLASHLIGHT, DEVICE_ID_KEYBOARD)).to_be(true);

         release(PhysicalKey.KeyShiftLeft);
         await tick();

         expect(action_state_pressed(action_state, ACTION_FLASHLIGHT, DEVICE_ID_KEYBOARD)).to_be(false, 'chord deactivated');
         expect(action_state_pressed(action_state, ACTION_MELEE, DEVICE_ID_KEYBOARD)).to_be(false, 'melee should remain suppressed');

         release(PhysicalKey.KeyF);
         await tick();
         press(PhysicalKey.KeyF);
         await tick();

         expect(action_state_pressed(action_state, ACTION_MELEE, DEVICE_ID_KEYBOARD)).to_be(true, 'melee active on fresh press');
      });

      it('chords (3 keys) should take priority over sub-chords (2 keys)', async () => {
         const ACTION_SAVE = 'Save';
         const ACTION_SAVE_AS = 'Save As';

         world.input.bind_chord(ACTION_SAVE, [PhysicalKey.KeyControlLeft, PhysicalKey.KeyS]);
         world.input.bind_chord(ACTION_SAVE_AS, [PhysicalKey.KeyControlLeft, PhysicalKey.KeyShiftLeft, PhysicalKey.KeyS]);

         press(PhysicalKey.KeyControlLeft);
         press(PhysicalKey.KeyShiftLeft);
         press(PhysicalKey.KeyS);
         await tick();

         expect(action_state_pressed(action_state, ACTION_SAVE_AS, DEVICE_ID_KEYBOARD)).to_be(true, 'longer chord wins');
         expect(action_state_pressed(action_state, ACTION_SAVE, DEVICE_ID_KEYBOARD)).to_be(false, 'shorter chord suppressed');
      });

      it('digital axis cancellation', async () => {
         const ACTION_MOVE = 'Move';

         world.input.bind_axis_pair(
            ACTION_MOVE,
            {
               digital_left: PhysicalKey.KeyA,
               digital_right: PhysicalKey.KeyD
            }
         );

         press(PhysicalKey.KeyA);
         await tick();
         expect(action_state_axis_pair(action_state, ACTION_MOVE, DEVICE_ID_KEYBOARD)).to_equal([-1, 0]);

         press(PhysicalKey.KeyD);
         await tick();
         expect(action_state_axis_pair(action_state, ACTION_MOVE, DEVICE_ID_KEYBOARD)).to_equal([0, 0], 'cancel out');

         release(PhysicalKey.KeyA);
         await tick();
         expect(action_state_axis_pair(action_state, ACTION_MOVE, DEVICE_ID_KEYBOARD)).to_equal([1, 0], 'right only');
      });
   });
}