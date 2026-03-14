'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/input/input-adapter-browser/src/ecs/systems/poll_gamepad.ts
 */

import { System } from '@eldritch-engine/ecs-core/types/system';
import type { Res } from '@eldritch-engine/ecs-core/types/markers';

import { PhysicalKey } from '@eldritch-engine/plugin-input-core/types/physical_keys';
import type { DeviceId } from '@eldritch-engine/plugin-input-core/types/device';

import { ResourceRawInput } from '@eldritch-engine/plugin-input-core/ecs/resources/raw_input';

import { ResourceBrowserInputState } from '@self/ecs/resources/browser_input_state';

// TODO: make this configurable
export const DEADZONE = 0.15;

export class SystemPollGamepad extends System {
   override order = -2_000_000_000;

   update(
      browser_state: Res<ResourceBrowserInputState>,
      raw_input: Res<ResourceRawInput>
   ) {
      const gamepads = navigator.getGamepads();

      for (let i = 0; i < gamepads.length; i++) {
         const current_gamepad = gamepads[i];
         const previous_state = browser_state.previous_gamepad_state.get(i);

         if (!current_gamepad) {
            if (previous_state) {
               browser_state.previous_gamepad_state.delete(i);
            }

            continue;
         }

         if (!previous_state) {
            browser_state.previous_gamepad_state.set(i, this.z_$clone_state(current_gamepad));

            continue;
         }

         const device_id = current_gamepad.index as DeviceId;

         for (let btn_idx = 0; btn_idx < current_gamepad.buttons.length; btn_idx++) {
            const curr = current_gamepad.buttons[btn_idx];
            const prev = previous_state.buttons[btn_idx];
            const key = this.z_$get_button_key(btn_idx);

            if (
               key == null
               || !curr
               || !prev
            ) {
               continue;
            }

            if (
               curr.pressed !== prev.pressed
               || (
                  curr.pressed
                  && Math.abs(curr.value - prev.value) > 0.01
               )
            ) {
               raw_input.events.push({
                  physical_input: key,
                  pressed: curr.pressed,
                  value: curr.value,
                  timestamp: performance.now(),
                  device_id
               });
            }
         }

         for (let axis_idx = 0; axis_idx < current_gamepad.axes.length; axis_idx++) {
            const curr_raw = current_gamepad.axes[axis_idx]!;
            const prev_raw = previous_state.axes[axis_idx]!;

            const key = this.z_$get_axis_key(axis_idx);

            if (key == null) {
               continue;
            }

            const curr_val = this.z_$apply_deadzone(curr_raw);
            const prev_val = this.z_$apply_deadzone(prev_raw);

            if (Math.abs(curr_val - prev_val) > 0.001) {
               raw_input.events.push({
                  physical_input: key,
                  pressed: curr_val !== 0,
                  value: curr_val,
                  timestamp: performance.now(),
                  device_id
               });
            }
         }

         browser_state.previous_gamepad_state.set(i, this.z_$clone_state(current_gamepad));
      }
   }

   z_$clone_state(gp: Gamepad) {
      return {
         buttons: gp.buttons
            .map((b) => ({
               touched: b.touched,
               pressed: b.pressed,
               value: b.value
            })),
         axes: [...gp.axes]
      };
   }

   z_$apply_deadzone(value: number): number {
      const abs = Math.abs(value);

      if (abs > DEADZONE) {
         const range = 1.0 - DEADZONE;
         const scaled = (abs - DEADZONE) / range;

         return Math.sign(value) * Math.min(1.0, scaled);
      }

      return 0;
   }

   z_$get_button_key(i: number): PhysicalKey | undefined {
      switch (i) {
         case 0: {
            return PhysicalKey.GamepadButtonSouth;
         }

         case 1: {
            return PhysicalKey.GamepadButtonEast;
         }

         case 2: {
            return PhysicalKey.GamepadButtonWest;
         }

         case 3: {
            return PhysicalKey.GamepadButtonNorth;
         }

         case 4: {
            return PhysicalKey.GamepadLeftBumper;
         }

         case 5: {
            return PhysicalKey.GamepadRightBumper;
         }

         case 6: {
            return PhysicalKey.GamepadLeftTriggerButton;
         }

         case 7: {
            return PhysicalKey.GamepadRightTriggerButton;
         }

         case 8: {
            return PhysicalKey.GamepadSelect;
         }

         case 9: {
            return PhysicalKey.GamepadStart;
         }

         case 10: {
            return PhysicalKey.GamepadLeftStickPress;
         }

         case 11: {
            return PhysicalKey.GamepadRightStickPress;
         }

         case 12: {
            return PhysicalKey.GamepadDpadUp;
         }

         case 13: {
            return PhysicalKey.GamepadDpadDown;
         }

         case 14: {
            return PhysicalKey.GamepadDpadLeft;
         }

         case 15: {
            return PhysicalKey.GamepadDpadRight;
         }

         default: {
            return;
         }
      }
   }

   z_$get_axis_key(i: number): PhysicalKey | undefined {
      switch (i) {
         case 0: {
            return PhysicalKey.GamepadLeftStickX;
         }

         case 1: {
            return PhysicalKey.GamepadLeftStickY;
         }

         case 2: {
            return PhysicalKey.GamepadRightStickX;
         }

         case 3: {
            return PhysicalKey.GamepadRightStickY;
         }

         default: {
            return;
         }
      }
   }
}