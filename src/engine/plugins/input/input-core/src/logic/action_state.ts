'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/input/input-core/src/logic/action_state.ts
 */

import type { Action } from '@self/types/input';
import type { DeviceId } from '@self/types/device';
import type { ActionData } from '@self/types/input';

import { ResourceActionState } from '@self/ecs/resources/action_state';

export function action_state_get_data(
   res: ResourceActionState,
   //
   action: Action,
   //
   device_id: DeviceId
): ActionData | undefined {
   const device_states = res.state.get(String(action));

   return device_states?.get(device_id) as ActionData;
}

export function action_state_pressed(
   res: ResourceActionState,
   //
   action: Action,
   //
   device_id: DeviceId
): boolean {
   return action_state_get_data(res, action, device_id)?.pressed
      ?? false;
}

export function action_state_just_pressed(
   res: ResourceActionState,
   //
   action: Action,
   //
   device_id: DeviceId,
   include_latched = true
): boolean {
   const data = action_state_get_data(res, action, device_id);

   if (!data) {
      return false;
   }

   return data.just_pressed
      || (
         include_latched
         && data.just_pressed_latched
      );
}

export function action_state_just_released(
   res: ResourceActionState,
   //
   action: Action,
   //
   device_id: DeviceId,
   include_latched = true
): boolean {
   const data = action_state_get_data(res, action, device_id);

   if (!data) {
      return false;
   }

   return data.just_released
      || (
         include_latched
         && data.just_released_latched
      );
}

export function action_state_value(
   res: ResourceActionState,
   //
   action: Action,
   //
   device_id: DeviceId
): number {
   return action_state_get_data(res, action, device_id)?.value
      ?? 0;
}

export function action_state_axis_pair(
   res: ResourceActionState,
   //
   action: Action,
   //
   device_id: DeviceId
): [number, number] | undefined {
   const data = action_state_get_data(res, action, device_id);

   if (data) {
      return [
         data.axis_pair[0]!,
         data.axis_pair[1]!
      ];
   }

   return;
}

export function action_state_just_tapped(
   res: ResourceActionState,
   //
   action: Action,
   //
   device_id: DeviceId
): boolean {
   return action_state_get_data(res, action, device_id)?.just_tapped
      ?? false;
}

export function action_state_just_double_tapped(
   res: ResourceActionState,
   action: Action,
   device_id: DeviceId
): boolean {
   return action_state_get_data(res, action, device_id)?.just_double_tapped
      ?? false;
}

export function action_state_is_holding(
   res: ResourceActionState,
   //
   action: Action,
   //
   device_id: DeviceId
): boolean {
   return action_state_get_data(res, action, device_id)?.is_holding
      ?? false;
}

export function action_state_just_started_holding(
   res: ResourceActionState,
   //
   action: Action,
   //
   device_id: DeviceId
): boolean {
   return action_state_get_data(res, action, device_id)?.just_started_holding
      ?? false;
}

export function action_state_just_stopped_holding(
   res: ResourceActionState,
   //
   action: Action,
   //
   device_id: DeviceId
): boolean {
   return action_state_get_data(res, action, device_id)?.just_stopped_holding
      ?? false;
}

export function action_state_any_pressed(
   res: ResourceActionState,
   //
   action: Action
): boolean {
   const device_states = res.state.get(String(action));

   if (!device_states) {
      return false;
   }

   for (const data of device_states.values()) {
      if (data.pressed) {
         return true;
      }
   }

   return false;
}

export function action_state_any_just_pressed(
   res: ResourceActionState,
   //
   action: Action,
   include_latched = true
): boolean {
   const device_states = res.state.get(String(action));

   if (!device_states) {
      return false;
   }

   for (const data of device_states.values()) {
      if (
         data.just_pressed
         || (
            include_latched
            && data.just_pressed_latched
         )
      ) {
         return true;
      }
   }

   return false;
}

export function action_state_any_just_released(
   res: ResourceActionState,
   //
   action: Action,
   include_latched = true
): boolean {
   const device_states = res.state.get(String(action));

   if (!device_states) {
      return false;
   }

   for (const data of device_states.values()) {
      if (
         data.just_released
         || (
            include_latched
            && data.just_released_latched
         )
      ) {
         return true;
      }
   }

   return false;
}

export function action_state_get_highest_value(
   res: ResourceActionState,
   //
   action: Action
): {
   value: number;
   device_id: DeviceId
} | undefined {
   const device_states = res.state.get(String(action));

   if (
      !device_states
      || device_states.size === 0
   ) {
      return;
   }

   let highest_value = 0;
   let source_device_id: DeviceId | undefined;

   for (const [device_id, data] of device_states.entries()) {
      if (Math.abs(data.value) >= Math.abs(highest_value)) {
         if (
            Math.abs(data.value) > Math.abs(highest_value)
            || source_device_id == null
            || device_id < source_device_id
         ) {
            highest_value = data.value;
            source_device_id = device_id;
         }
      }
   }

   return source_device_id != null
      ? {
         value: highest_value,
         device_id: source_device_id
      }
      : undefined;
}

export function action_state_get_first_axis_pair(
   res: ResourceActionState,
   //
   action: Action
): {
   pair: [number, number];
   device_id: DeviceId
} | undefined {
   const device_states = res.state.get(String(action));

   if (!device_states) {
      return;
   }

   const sorted_device_ids = [...device_states.keys()].sort((a, b) => a - b);

   for (const device_id of sorted_device_ids) {
      const data = device_states.get(device_id);

      if (
         data
         && (
            data.axis_pair[0] !== 0
            || data.axis_pair[1] !== 0
         )
      ) {
         return {
            pair: [
               data.axis_pair[0]!,
               data.axis_pair[1]!
            ],
            device_id
         };
      }
   }

   return;
}

export function action_state_get_active_devices(
   res: ResourceActionState,
   //
   action: Action
): DeviceId[] {
   const device_states = res.state.get(String(action));

   if (!device_states) {
      return [];
   }

   const active_devices: DeviceId[] = [];

   for (const [device_id, data] of device_states.entries()) {
      if (data.pressed) {
         active_devices.push(device_id);
      }
   }

   return active_devices;
}

export function action_state_ensure_entry(
   res: ResourceActionState,
   //
   action: Action,
   device_id: DeviceId
): ActionData {
   const device_states = res.state.emplace(String(action));

   return device_states.emplace(device_id) as ActionData;
}

export function action_state_update(
   res: ResourceActionState,
   //
   action: Action,
   device_id: DeviceId,
   //
   pressed: boolean,
   value: number,
   //
   timestamp: number,
   //
   tick_start_timestamp: number = 0
): void {
   const data = action_state_ensure_entry(res, action, device_id);

   if (
      timestamp < data.timestamp
      && data.timestamp !== 0
   ) {
      return;
   }

   const previously_pressed = data.pressed;

   data.pressed = pressed;
   data.value = pressed ? value : 0;
   data.timestamp = timestamp;

   if (tick_start_timestamp > 0) {
      const offset_ms = Math.max(0, timestamp - tick_start_timestamp);
      const offset_us = (offset_ms * 1000) | 0;

      data.subtick_offsets.push(offset_us);
   }

   if (
      !previously_pressed
      && pressed
   ) {
      data.just_pressed = true;
      data.just_pressed_latched = true;
      data.just_released = false;
   } else if (
      previously_pressed
      && !pressed
   ) {
      data.just_released = true;
      data.just_released_latched = true;
      data.just_pressed = false;
   }
}

export function action_state_update_axis_pair(
   res: ResourceActionState,
   //
   action: Action,
   device_id: DeviceId,
   //
   x: number,
   y: number,
   //
   timestamp: number
): void {
   const data = action_state_ensure_entry(res, action, device_id);

   if (timestamp >= data.timestamp) {
      data.axis_pair[0] = x;
      data.axis_pair[1] = y;
      data.timestamp = timestamp;
   }
}

export function action_state_pre_update(
   res: ResourceActionState
): void {
   for (const device_states of res.state.values()) {
      for (const data of device_states.values()) {
         data.just_pressed = false;
         data.just_released = false;
         data.just_tapped = false;
         data.just_double_tapped = false;
         data.just_started_holding = false;
         data.just_stopped_holding = false;
         data.subtick_offsets.clear();

         if (!data.pressed) {
            data.value = 0;
         }
      }
   }
}

export function action_state_reset_latched(
   res: ResourceActionState
): void {
   for (const device_states of res.state.values()) {
      for (const data of device_states.values()) {
         data.just_pressed_latched = false;
         data.just_released_latched = false;
      }
   }
}

export function action_state_clear(
   res: ResourceActionState
): void {
   for (const device_states of res.state.values()) {
      device_states.clear();
   }

   res.state.clear();
}