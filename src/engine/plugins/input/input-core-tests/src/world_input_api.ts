'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/input/input-core-tests/src/world_input_api.ts
 */

import { describe, it, expect, before_each, after_each, spy_on, type Mock } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import { PluginInputCore } from '@eldritch-engine/plugin-input-core/ecs/plugin';

import { ResourceRawInput } from '@eldritch-engine/plugin-input-core/ecs/resources/raw_input';
import { ResourceActionState } from '@eldritch-engine/plugin-input-core/ecs/resources/action_state';

import { PhysicalKey } from '@eldritch-engine/plugin-input-core/types/physical_keys';
import { DEVICE_ID_KEYBOARD, DEVICE_ID_MOUSE } from '@eldritch-engine/plugin-input-core/types/device';

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('world input api', () => {
      let world: World;

      let raw_input: ResourceRawInput;
      let mock_time = 1000;
      let perf_spy: Mock<any>;

      before_each(async () => {
         mock_time = 1000;
         perf_spy = spy_on(performance, 'now').mock_implementation(() => mock_time);

         world = new World({
            storage_backend,
            logger_options: {
               log_level: 5
            }
         });

         await world.add_plugins([
            new DefaultPlugins(),
            //
            new PluginInputCore()
         ]);

         await world.initialize();

         raw_input = world.storage.get(ResourceRawInput)!;
      });

      after_each(() => {
         if (perf_spy) {
            perf_spy.mock.restore();
         }
      });

      const tick = async (delta_ms: number = 16) => {
         mock_time += delta_ms;

         await world.update(Schedule.RenderFirstUpdate);

         // @ts-expect-error - clear events manually for precise testing
         raw_input.events.length = 0;
      };

      const press = (key: PhysicalKey, device = DEVICE_ID_KEYBOARD) => {
         raw_input.events.push({
            physical_input: key,
            pressed: true,
            value: 1.0,
            timestamp: mock_time,
            device_id: device
         });
      };

      const release = (key: PhysicalKey, device = DEVICE_ID_KEYBOARD) => {
         raw_input.events.push({
            physical_input: key,
            pressed: false,
            value: 0.0,
            timestamp: mock_time,
            device_id: device
         });
      };

      const value_event = (key: PhysicalKey, value: number, device = DEVICE_ID_KEYBOARD) => {
         raw_input.events.push({
            physical_input: key,
            pressed: value !== 0,
            value: value,
            timestamp: mock_time,
            device_id: device
         });
      };

      describe('binding configuration methods', () => {
         it('bind_button / get_button_action', () => {
            world.input.bind_button('Jump', PhysicalKey.KeySpace);
            expect(world.input.get_button_action(PhysicalKey.KeySpace)).to_be('Jump');
         });

         it('bind_chord / get_chord_action', () => {
            world.input.bind_chord('Save', [PhysicalKey.KeyControlLeft, PhysicalKey.KeyS]);

            const action = world.input.get_chord_action([PhysicalKey.KeyControlLeft, PhysicalKey.KeyS]);
            expect(action).to_be('Save');
            expect(world.input.get_chord_action([PhysicalKey.KeyS, PhysicalKey.KeyControlLeft])).to_be('Save');
         });

         it('is_key_in_chord', () => {
            world.input.bind_chord('Save', [PhysicalKey.KeyControlLeft, PhysicalKey.KeyS]);

            expect(world.input.is_key_in_chord(PhysicalKey.KeyControlLeft)).to_be(true);
            expect(world.input.is_key_in_chord(PhysicalKey.KeyS)).to_be(true);
            expect(world.input.is_key_in_chord(PhysicalKey.KeyA)).to_be(false);
         });

         it('get_chord_action_by_key', () => {
            world.input.bind_chord('Save', [PhysicalKey.KeyControlLeft, PhysicalKey.KeyS]);

            const sorted_key = [PhysicalKey.KeyControlLeft, PhysicalKey.KeyS].sort((a, b) => a - b).join('+');

            expect(world.input.get_chord_action_by_key(sorted_key)).to_be('Save');
         });

         it('bind_axis_single / get_axis_action', () => {
            world.input.bind_axis_single('Zoom', PhysicalKey.MouseWheelY);
            expect(world.input.get_axis_action(PhysicalKey.MouseWheelY)).to_be('Zoom');
         });

         it('bind_axis_pair / get_axis_pair_inputs', () => {
            world.input.bind_axis_pair('Move', {
               digital_up: PhysicalKey.KeyW,
               digital_down: PhysicalKey.KeyS,
               digital_left: PhysicalKey.KeyA,
               digital_right: PhysicalKey.KeyD
            });

            const binding = world.input.get_axis_pair_inputs('Move');
            expect(binding).to_be_defined();
            expect(binding!.up).to_be(PhysicalKey.KeyW);
            expect(binding!.left).to_be(PhysicalKey.KeyA);
         });

         it('bind_tap / get_tap_details', () => {
            world.input.bind_tap(
               'Interact',
               PhysicalKey.KeyE,
               { timing_override: { max_tap_duration_ms: 500 } }
            );

            const details = world.input.get_tap_details(PhysicalKey.KeyE);
            expect(details?.action).to_be('Interact');
            expect(details?.timing_override.max_tap_duration_ms).to_be(500);
         });

         it('bind_hold / get_hold_details', () => {
            world.input.bind_hold('Charge', PhysicalKey.KeyC);

            const details = world.input.get_hold_details(PhysicalKey.KeyC);
            expect(details?.action).to_be('Charge');
         });

         it('bind_double_tap / get_double_tap_details', () => {
            world.input.bind_double_tap('Dash', PhysicalKey.KeyShiftLeft);

            const details = world.input.get_double_tap_details(PhysicalKey.KeyShiftLeft);
            expect(details?.action).to_be('Dash');
         });

         it('clear_bindings', () => {
            world.input.bind_button('Jump', PhysicalKey.KeySpace);
            world.input.clear_bindings();

            expect(world.input.get_button_action(PhysicalKey.KeySpace)).to_be_undefined();
         });
      });

      describe('runtime state queries', () => {
         before_each(() => {
            world.input.bind_button('Jump', PhysicalKey.KeySpace);
            world.input.bind_axis_single('Scroll', PhysicalKey.MouseWheelY);
         });

         it('pressed / just_pressed / just_released', async () => {
            press(PhysicalKey.KeySpace);
            await tick();

            expect(world.input.just_pressed('Jump', DEVICE_ID_KEYBOARD)).to_be(true);
            expect(world.input.pressed('Jump', DEVICE_ID_KEYBOARD)).to_be(true);
            expect(world.input.just_released('Jump', DEVICE_ID_KEYBOARD)).to_be(false);

            await tick();

            expect(world.input.just_pressed('Jump', DEVICE_ID_KEYBOARD)).to_be(false, 'just_pressed should be false on next tick');
            expect(world.input.pressed('Jump', DEVICE_ID_KEYBOARD)).to_be(true, 'pressed should remain true');

            release(PhysicalKey.KeySpace);
            await tick();

            expect(world.input.just_released('Jump', DEVICE_ID_KEYBOARD)).to_be(true);
            expect(world.input.pressed('Jump', DEVICE_ID_KEYBOARD)).to_be(false);
         });

         it('value', async () => {
            value_event(PhysicalKey.MouseWheelY, 50, DEVICE_ID_MOUSE);
            await tick();

            expect(world.input.value('Scroll', DEVICE_ID_MOUSE)).to_be(50);
         });

         it('axis_pair', async () => {
            world.input.bind_axis_pair(
               'Move',
               {
                  digital_up: PhysicalKey.KeyW,
                  digital_left: PhysicalKey.KeyA
               }
            );

            press(PhysicalKey.KeyW); // Y+
            press(PhysicalKey.KeyA); // X-
            await tick();

            expect(world.input.axis_pair('Move', DEVICE_ID_KEYBOARD)).to_equal([-1, 1]);
         });

         it('just_tapped', async () => {
            world.input.bind_tap('Poke', PhysicalKey.KeyP);

            press(PhysicalKey.KeyP);
            await tick(50);
            release(PhysicalKey.KeyP);
            await tick(10);

            expect(world.input.just_tapped('Poke', DEVICE_ID_KEYBOARD)).to_be(true);
         });

         it('is_holding / just_started_holding / just_stopped_holding', async () => {
            world.input.bind_hold('Block', PhysicalKey.KeyB);

            press(PhysicalKey.KeyB);
            await tick(100);
            expect(world.input.is_holding('Block', DEVICE_ID_KEYBOARD)).to_be(false);

            await tick(250);
            expect(world.input.just_started_holding('Block', DEVICE_ID_KEYBOARD)).to_be(true);
            expect(world.input.is_holding('Block', DEVICE_ID_KEYBOARD)).to_be(true);

            await tick(16);
            expect(world.input.just_started_holding('Block', DEVICE_ID_KEYBOARD)).to_be(false);
            expect(world.input.is_holding('Block', DEVICE_ID_KEYBOARD)).to_be(true);

            release(PhysicalKey.KeyB);
            await tick(16);
            expect(world.input.just_stopped_holding('Block', DEVICE_ID_KEYBOARD)).to_be(true);
            expect(world.input.is_holding('Block', DEVICE_ID_KEYBOARD)).to_be(false);
         });

         it('just_double_tapped', async () => {
            world.input.bind_double_tap('Dash', PhysicalKey.KeyD);

            press(PhysicalKey.KeyD);
            await tick(50);
            release(PhysicalKey.KeyD);
            await tick(50);
            press(PhysicalKey.KeyD);
            await tick(16);

            expect(world.input.just_double_tapped('Dash', DEVICE_ID_KEYBOARD)).to_be(true);
         });

         it('any_pressed / any_just_pressed / any_just_released', async () => {
            world.input.bind_button('Jump', PhysicalKey.GamepadButtonSouth);

            press(PhysicalKey.KeySpace, DEVICE_ID_KEYBOARD);
            await tick();

            expect(world.input.any_just_pressed('Jump')).to_be(true);
            expect(world.input.any_pressed('Jump')).to_be(true);

            press(PhysicalKey.GamepadButtonSouth, 1);
            await tick();

            expect(world.input.any_pressed('Jump')).to_be(true);
            expect(world.input.any_just_pressed('Jump')).to_be(true, 'just pressed on device 1');

            release(PhysicalKey.KeySpace, DEVICE_ID_KEYBOARD);
            await tick();

            expect(world.input.any_pressed('Jump')).to_be(true, 'still pressed by device 1');
            expect(world.input.any_just_released('Jump')).to_be(true, 'just released by keyboard'); // note: not all devices released, its specific to the device

            release(PhysicalKey.GamepadButtonSouth, 1);
            await tick();
            expect(world.input.any_pressed('Jump')).to_be(false);
         });

         it('get_highest_value', async () => {
            world.input.bind_axis_single('Throttle', PhysicalKey.GamepadRightTrigger);

            value_event(PhysicalKey.GamepadRightTrigger, 0.5, 1);
            value_event(PhysicalKey.GamepadRightTrigger, 0.9, 2);

            await tick();

            const highest = world.input.get_highest_value('Throttle');
            expect(highest?.value).to_be(0.9);
            expect(highest?.device_id).to_be(2);
         });

         it('get_first_axis_pair', async () => {
            world.input.bind_axis_pair('Move', { digital_up: PhysicalKey.KeyW });

            press(PhysicalKey.KeyW, DEVICE_ID_KEYBOARD);
            await tick();

            const result = world.input.get_first_axis_pair('Move');
            expect(result?.device_id).to_be(DEVICE_ID_KEYBOARD);
            expect(result?.pair).to_equal([0, 1]);
         });

         it('get_active_devices', async () => {
            press(PhysicalKey.KeySpace, DEVICE_ID_KEYBOARD);
            press(PhysicalKey.KeySpace, 99);
            await tick();

            const devices = world.input.get_active_devices('Jump');
            expect(devices).to_contain(DEVICE_ID_KEYBOARD);
            expect(devices).to_contain(99);
         });

         it('clear_state', async () => {
            press(PhysicalKey.KeySpace);
            await tick();

            expect(world.input.pressed('Jump', DEVICE_ID_KEYBOARD)).to_be(true);

            world.input.clear_state();

            const action_state_res = world.storage.get(ResourceActionState)!;
            expect(action_state_res.state.size).to_be(0, 'action state map should be completely empty');
         });
      });
   });
}