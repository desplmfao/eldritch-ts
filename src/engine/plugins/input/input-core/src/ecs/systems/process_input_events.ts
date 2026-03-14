'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/input/input-core/src/ecs/systems/process_input_events.ts
 */

import type { IGuerreroSet } from '@eldritch-engine/type-utils/guerrero/interfaces';

import { System } from '@eldritch-engine/ecs-core/types/system';
import type { Res } from '@eldritch-engine/ecs-core/types/markers';

import { ActionData, RawInputEvent } from '@self/types/input';
import { type PhysicalKey, PhysicalKey as PK } from '@self/types/physical_keys';
import { type DeviceId, DEVICE_ID_MOUSE } from '@self/types/device';

import { ResourceInputMap } from '@self/ecs/resources/input_map';
import { ResourceActionState } from '@self/ecs/resources/action_state';
import { ResourceInputTimingConfig } from '@self/ecs/resources/input_timing_config';
import { ResourceInputTrackingState } from '@self/ecs/resources/tracking_state';
import { ResourceRawInput } from '@self/ecs/resources/raw_input';

import { ResourceLoopControl } from '@eldritch-engine/ecs-core/ecs/resources/loop_control';
import { ResourceCurrentSchedule } from '@eldritch-engine/ecs-core/ecs/resources/core';
import { Schedule, is_fixed_schedule } from '@eldritch-engine/ecs-core/types/schedule';

import {
   input_map_get_tap_details,
   input_map_get_hold_details,
   input_map_get_double_tap_details,
   input_map_get_button_action,
   input_map_get_axis_action,
   input_map_get_all_chord_keys,
   input_map_get_chord_action_by_key
} from '@self/logic/input_map';

import {
   action_state_pre_update,
   action_state_update_axis_pair,
   action_state_update,
   action_state_ensure_entry
} from '@self/logic/action_state';

const RELATIVE_PHYSICAL_KEYS = [
   PK.MouseMoveX,
   PK.MouseMoveY,
   PK.MouseWheelX,
   PK.MouseWheelY
] as const;

export class SystemProcessInputEvents extends System {
   override order = -1_000_000_000;

   update(
      raw_input: Res<ResourceRawInput>,
      input_map: Res<ResourceInputMap>,
      action_state: Res<ResourceActionState>,
      tracking_state: Res<ResourceInputTrackingState>,
      default_timing_config: Res<ResourceInputTimingConfig>,
      loop_control: Res<ResourceLoopControl>,
      current_schedule: Res<ResourceCurrentSchedule>
   ) {
      const now = performance.now();

      let tick_start_time = 0;
      const schedule = current_schedule.data ?? Schedule.FixedUpdate;

      if (is_fixed_schedule(schedule)) {
         tick_start_time = loop_control.last_fixed_tick_time_ms;
      } else {
         tick_start_time = loop_control.last_render_time_ms;
      }

      action_state_pre_update(action_state);

      tracking_state.taps_this_tick.clear();
      tracking_state.double_taps_this_tick.clear();
      tracking_state.hold_starts_this_tick.clear();
      tracking_state.hold_stops_this_tick.clear();

      const consumed_inputs_this_frame = new Set<string>();
      const latest_physical_states_this_tick = new Map<string, RawInputEvent>();

      for (const event of raw_input.events) {
         const physical_key = `${event.physical_input}:${event.device_id}`;
         const existing_latest = latest_physical_states_this_tick.get(physical_key);

         if (
            !existing_latest
            || event.timestamp >= existing_latest.timestamp
         ) {
            latest_physical_states_this_tick.set(physical_key, event);
         }

         if (event.pressed) {
            raw_input.active_physical_keys.set(event.physical_input, true);
         } else {
            raw_input.active_physical_keys.set(event.physical_input, false);

            tracking_state.suppressed_keys.delete(physical_key);
         }

         const is_relative = RELATIVE_PHYSICAL_KEYS.includes(event.physical_input as (typeof RELATIVE_PHYSICAL_KEYS)[number]);

         if (!is_relative) {
            this.z_$process_physical_button_timing(event, default_timing_config, input_map, tracking_state);
         }
      }

      this.z_$update_chord_states(
         input_map,
         action_state,
         tracking_state,
         //
         consumed_inputs_this_frame,
         now,
         tick_start_time
      );

      this.z_$update_ongoing_holds(
         default_timing_config,
         input_map,
         tracking_state,
         //
         consumed_inputs_this_frame,
         now
      );

      this.z_$update_action_state_from_physical(
         input_map,
         action_state,
         raw_input,
         //
         latest_physical_states_this_tick,
         consumed_inputs_this_frame,
         //
         tracking_state.suppressed_keys,
         tick_start_time
      );

      this.z_$reset_stale_relative_inputs(
         input_map,
         action_state,
         //
         latest_physical_states_this_tick,
         now,
         tick_start_time
      );

      this.z_$update_hold_states_from_tracker(
         action_state,
         tracking_state,
         //
         now,
         tick_start_time
      );

      raw_input.events.clear();
   }

   z_$process_physical_button_timing(
      event: RawInputEvent,
      //
      default_timing_config: ResourceInputTimingConfig,
      input_map: ResourceInputMap,
      tracking_state: ResourceInputTrackingState
   ): void {
      const tracker_key = `${event.physical_input}:${event.device_id}`;
      const state = tracking_state.physical_input_tracker.emplace(tracker_key);

      const tap_mapping = input_map_get_tap_details(input_map, event.physical_input);
      const hold_mapping = input_map_get_hold_details(input_map, event.physical_input);
      const double_tap_mapping = input_map_get_double_tap_details(input_map, event.physical_input);

      const tap_override = tap_mapping?.timing_override?.has_override
         ? tap_mapping.timing_override
         : undefined;

      const double_tap_override = double_tap_mapping?.timing_override?.has_override
         ? double_tap_mapping.timing_override
         : undefined;

      const max_tap_duration = tap_override?.max_tap_duration_ms
         ?? default_timing_config.max_tap_duration_ms;

      const max_double_tap_interval = double_tap_override?.max_double_tap_interval_ms
         ?? default_timing_config.max_double_tap_interval_ms;

      if (
         !state.currently_pressed
         && event.pressed
      ) {
         state.press_start_time = event.timestamp;
         state.currently_pressed = true;
         state.hold_triggered = false;

         if (
            state.tap_detected_time > 0
            && (event.timestamp - state.tap_detected_time) <= max_double_tap_interval
         ) {
            if (double_tap_mapping) {
               tracking_state.double_taps_this_tick.add(`${double_tap_mapping.action}:${event.device_id}`);
            }

            state.tap_detected_time = 0;
         }
      } else if (
         state.currently_pressed
         && !event.pressed
      ) {
         const press_duration_ms = event.timestamp - state.press_start_time;

         state.last_release_time = event.timestamp;
         state.currently_pressed = false;

         if (
            !state.hold_triggered
            && press_duration_ms <= max_tap_duration
         ) {
            if (!tracking_state.suppressed_keys.has(tracker_key)) {
               if (tap_mapping) {
                  tracking_state.taps_this_tick.add(`${tap_mapping.action}:${event.device_id}`);
               }

               state.tap_detected_time = (double_tap_mapping) ? event.timestamp : 0;
            }
         } else {
            state.tap_detected_time = 0;
         }

         if (state.hold_triggered) {
            if (hold_mapping) {
               tracking_state.hold_stops_this_tick.add(`${hold_mapping.action}:${event.device_id}`);
            }

            state.hold_triggered = false;
         }
      }
   }

   z_$update_ongoing_holds(
      default_timing_config: ResourceInputTimingConfig,
      input_map: ResourceInputMap,
      tracking_state: ResourceInputTrackingState,
      //
      consumed_inputs: Set<string>,
      now: number
   ): void {
      for (const [tracker_key, state] of tracking_state.physical_input_tracker.entries()) {
         if (
            consumed_inputs.has(tracker_key)
            || tracking_state.suppressed_keys.has(tracker_key)
         ) {
            continue;
         }

         if (
            state.currently_pressed
            && !state.hold_triggered
         ) {
            const current_press_duration_ms = now - state.press_start_time;
            const [physical_input_str, device_id_str] = tracker_key.split(':');

            if (
               !physical_input_str
               || !device_id_str
            ) {
               continue;
            }

            const physical_input = Number.parseInt(physical_input_str, 10);
            const device_id = Number.parseInt(device_id_str, 10);

            if (
               Number.isNaN(device_id)
               || Number.isNaN(physical_input)
            ) {
               continue;
            }

            const hold_mapping = input_map_get_hold_details(input_map, physical_input);

            if (hold_mapping) {
               const hold_override = hold_mapping.timing_override.has_override
                  ? hold_mapping.timing_override
                  : undefined;

               const min_hold_duration = hold_override?.min_hold_duration_ms
                  ?? default_timing_config.min_hold_duration_ms;

               if (current_press_duration_ms >= min_hold_duration) {
                  tracking_state.hold_starts_this_tick.add(`${hold_mapping.action}:${device_id}`);

                  state.hold_triggered = true;
               }
            }
         }
      }
   }

   z_$update_hold_states_from_tracker(
      action_state: ResourceActionState,
      tracking_state: ResourceInputTrackingState,
      //
      now: number,
      tick_start_time: number
   ): void {
      const process_set = (
         set_data: IGuerreroSet<string>,
         handler: (data: ActionData) => void
      ) => {
         for (const entry of set_data) {
            const [action, device_id_str] = entry.split(':');

            if (
               !action
               || !device_id_str
            ) {
               continue;
            }

            const device_id = Number.parseInt(device_id_str, 10);
            const data = action_state_ensure_entry(action_state, action, device_id);

            handler(data);
         }
      };

      process_set(
         tracking_state.hold_starts_this_tick,
         (d) => {
            d.is_holding = true;
            d.just_started_holding = true;
            d.timestamp = now;

            if (tick_start_time > 0) {
               const offset_ms = Math.max(0, now - tick_start_time);
               const offset_us = (offset_ms * 1000) | 0;

               d.subtick_offsets.push(offset_us);
            }
         }
      );

      process_set(
         tracking_state.hold_stops_this_tick,
         (d) => {
            d.is_holding = false;
            d.just_stopped_holding = true;
            d.timestamp = now;

            if (tick_start_time > 0) {
               const offset_ms = Math.max(0, now - tick_start_time);
               const offset_us = (offset_ms * 1000) | 0;

               d.subtick_offsets.push(offset_us);
            }
         }
      );

      process_set(
         tracking_state.taps_this_tick,
         (d) => {
            d.just_tapped = true;
            d.timestamp = now;

            if (tick_start_time > 0) {
               const offset_ms = Math.max(0, now - tick_start_time);
               const offset_us = (offset_ms * 1000) | 0;

               d.subtick_offsets.push(offset_us);
            }
         }
      );

      process_set(
         tracking_state.double_taps_this_tick,
         (d) => {
            d.just_double_tapped = true;
            d.timestamp = now;

            if (tick_start_time > 0) {
               const offset_ms = Math.max(0, now - tick_start_time);
               const offset_us = (offset_ms * 1000) | 0;

               d.subtick_offsets.push(offset_us);
            }
         }
      );
   }

   z_$update_action_state_from_physical(
      input_map: ResourceInputMap,
      action_state: ResourceActionState,
      raw_input: ResourceRawInput,
      //
      latest_physical_states: Map<string, RawInputEvent>,
      consumed_inputs: Set<string>,
      suppressed_keys: IGuerreroSet<string>,
      tick_start_time: number
   ): void {
      const processed_axes_for_pairs = new Set<PhysicalKey>();

      for (const [action, pair_inputs] of input_map.axis_pair_map.entries()) {
         const relevant_devices = new Set<DeviceId>();

         const inputs_to_check = [
            pair_inputs.x,
            pair_inputs.y,
            //
            pair_inputs.up,
            pair_inputs.down,
            pair_inputs.left,
            pair_inputs.right
         ].filter(k => k != null) as PhysicalKey[];

         for (const input of inputs_to_check) {
            for (const [key, ev] of latest_physical_states.entries()) {
               if (key.startsWith(input + ':')) {
                  relevant_devices.add(ev.device_id);
               }
            }

            processed_axes_for_pairs.add(input);
         }

         const existing_state = action_state.state.get(action);

         if (existing_state) {
            for (const did of existing_state.keys()) relevant_devices.add(did);
         }

         for (const device_id of relevant_devices) {
            if (Number.isNaN(device_id)) {
               continue;
            }

            let x_val = 0;
            let y_val = 0;
            let timestamp = 0;

            if (pair_inputs.x != null) {
               const ev = latest_physical_states.get(`${pair_inputs.x}:${device_id}`);

               if (
                  ev
                  && !consumed_inputs.has(`${pair_inputs.x}:${device_id}`)
               ) {
                  x_val = ev.value;

                  timestamp = Math.max(timestamp, ev.timestamp);
               }
            }

            if (pair_inputs.y != null) {
               const ev = latest_physical_states.get(`${pair_inputs.y}:${device_id}`);

               if (
                  ev
                  && !consumed_inputs.has(`${pair_inputs.y}:${device_id}`)
               ) {
                  y_val = ev.value;

                  timestamp = Math.max(timestamp, ev.timestamp);
               }
            }

            if (
               pair_inputs.right != null
               && raw_input.active_physical_keys.get(pair_inputs.right)
               && !consumed_inputs.has(`${pair_inputs.right}:${device_id}`)
            ) {
               x_val += 1.0;
            }

            if (
               pair_inputs.left != null
               && raw_input.active_physical_keys.get(pair_inputs.left)
               && !consumed_inputs.has(`${pair_inputs.left}:${device_id}`)
            ) {
               x_val -= 1.0;
            }

            if (
               pair_inputs.up != null
               && raw_input.active_physical_keys.get(pair_inputs.up)
               && !consumed_inputs.has(`${pair_inputs.up}:${device_id}`)
            ) {
               y_val += 1.0;
            }

            if (
               pair_inputs.down != null
               && raw_input.active_physical_keys.get(pair_inputs.down)
               && !consumed_inputs.has(`${pair_inputs.down}:${device_id}`)
            ) {
               y_val -= 1.0;
            }

            x_val = Math.max(-1, Math.min(1, x_val));
            y_val = Math.max(-1, Math.min(1, y_val));

            if (timestamp === 0) {
               timestamp = performance.now();
            }

            action_state_update_axis_pair(
               action_state,
               //
               action,
               device_id,
               x_val,
               y_val,
               timestamp
            );
         }
      }

      for (const [, event] of latest_physical_states.entries()) {
         const physical_input = event.physical_input;
         const device_id = event.device_id;

         const tracker_key = `${physical_input}:${device_id}`;

         if (processed_axes_for_pairs.has(physical_input)) {
            continue;
         }

         if (consumed_inputs.has(tracker_key)) {
            continue;
         }

         if (suppressed_keys.has(tracker_key)) {
            continue;
         }

         const button_action = input_map_get_button_action(input_map, physical_input);

         if (button_action != null) {
            action_state_update(
               action_state,
               //
               button_action,
               device_id,
               //
               event.pressed,
               event.value,
               event.timestamp,
               tick_start_time
            );
         }

         const axis_action = input_map_get_axis_action(input_map, physical_input);

         const is_part_of_any_pair_def = Array.from(input_map.axis_pair_map.values())
            .some((p) => p.x === physical_input
               || p.y === physical_input
               || p.up === physical_input
               || p.down === physical_input
               || p.left === physical_input
               || p.right === physical_input
            );

         if (
            axis_action != null
            && !input_map.axis_pair_map.has(axis_action)
            && !is_part_of_any_pair_def
         ) {
            action_state_update(
               action_state,
               //
               axis_action,
               device_id,
               //
               event.pressed,
               event.value,
               event.timestamp,
               tick_start_time
            );
         }
      }
   }

   z_$reset_stale_relative_inputs(
      input_map: ResourceInputMap,
      action_state: ResourceActionState,
      //
      latest_physical_states: Map<string, RawInputEvent>,
      now: number,
      tick_start_time: number
   ): void {
      for (const [physical_input, action] of input_map.axis_action_map.entries()) {
         if (RELATIVE_PHYSICAL_KEYS.includes(physical_input as (typeof RELATIVE_PHYSICAL_KEYS)[number])) {
            const key = `${physical_input}:${DEVICE_ID_MOUSE}`;

            if (!latest_physical_states.has(key)) {
               action_state_update(
                  action_state,
                  //
                  action,
                  //
                  DEVICE_ID_MOUSE,
                  false,
                  0,
                  now,
                  tick_start_time
               );
            }
         }
      }
   }

   z_$update_chord_states(
      input_map: ResourceInputMap,
      action_state: ResourceActionState,
      tracking_state: ResourceInputTrackingState,
      //
      consumed_inputs_out: Set<string>,
      now: number,
      tick_start_time: number
   ): void {
      const active_physical_keys_per_device = new Map<DeviceId, Set<PhysicalKey>>();

      for (const [tracker_key, state] of tracking_state.physical_input_tracker.entries()) {
         if (state.currently_pressed) {
            const [physical_input_str, device_id_str] = tracker_key.split(':');

            if (
               !physical_input_str
               || !device_id_str
            ) {
               continue;
            }

            const physical_input = Number.parseInt(physical_input_str, 10);
            const device_id = Number.parseInt(device_id_str, 10);

            if (
               Number.isNaN(device_id)
               || Number.isNaN(physical_input)
            ) {
               continue;
            }

            if (!active_physical_keys_per_device.has(device_id)) {
               active_physical_keys_per_device.set(device_id, new Set());
            }

            active_physical_keys_per_device.get(device_id)!.add(physical_input);
         }
      }

      const all_chords = Array.from(input_map_get_all_chord_keys(input_map))
         .map(chord_key => ({
            key: chord_key,
            length: chord_key.split('+').length
         }))
         .sort((a, b) => b.length - a.length);

      for (const { key: chord_key } of all_chords) {
         const chord_action = input_map_get_chord_action_by_key(input_map, chord_key);

         if (!chord_action) {
            continue;
         }

         const required_keys_str = chord_key.split('+');
         const required_keys = required_keys_str.map((k) => Number.parseInt(k, 10));

         const devices_to_check = new Set<DeviceId>(active_physical_keys_per_device.keys());

         for (const device_id of devices_to_check) {
            const pressed_keys = active_physical_keys_per_device.get(device_id)!;

            let is_fully_active = true;
            let latest_event_time = 0;

            for (const req_key of required_keys) {
               const tracker_key = `${req_key}:${device_id}`;

               if (!pressed_keys.has(req_key)) {
                  is_fully_active = false;

                  break;
               }

               if (consumed_inputs_out.has(tracker_key)) {
                  is_fully_active = false;

                  break;
               }

               const phys_state = tracking_state.physical_input_tracker.get(tracker_key);

               if (phys_state) {
                  latest_event_time = Math.max(latest_event_time, phys_state.press_start_time);
               }
            }

            if (latest_event_time === 0) {
               latest_event_time = now;
            }

            const current_data = action_state_ensure_entry(
               action_state,
               //
               chord_action,
               device_id
            );

            const was_pressed = current_data.pressed;

            if (is_fully_active) {
               action_state_update(
                  action_state,
                  //
                  chord_action,
                  //
                  device_id,
                  true,
                  1.0,
                  latest_event_time,
                  tick_start_time
               );

               for (const req_key of required_keys) {
                  const tracker_key = `${req_key}:${device_id}`;

                  consumed_inputs_out.add(tracker_key);
                  tracking_state.suppressed_keys.add(tracker_key);
               }
            } else {
               if (was_pressed) {
                  action_state_update(
                     action_state,
                     //
                     chord_action,
                     //
                     device_id,
                     false,
                     0.0,
                     now,
                     tick_start_time
                  );
               }
            }
         }
      }
   }
}