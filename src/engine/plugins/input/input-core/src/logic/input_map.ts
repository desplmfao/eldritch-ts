'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/input/input-core/src/logic/input_map.ts
 */

import type { Action, AxisPairBindOptions, TapHoldOpts } from '@self/types/input';
import type { PhysicalKey, Chord } from '@self/types/physical_keys';

import type { ResourceInputTimingConfig } from '@self/ecs/resources/input_timing_config';
import { ResourceInputMap, type MappingTimingOverride, type MappingDetails } from '@self/ecs/resources/input_map';
import type { AxisPairBinding } from '@self/ecs/resources/input_map';

/** maps a standard button press/release to an action */
export function input_map_bind_button(
   map: ResourceInputMap,
   //
   action: Action,
   physical_input: PhysicalKey
): void {
   map.single_action_map.set(physical_input, String(action));
}

/** maps a combination of simultaneously pressed keys to an action */
export function input_map_bind_chord(
   map: ResourceInputMap,
   //
   action: Action,
   //
   chord: Chord
): void {
   if (chord.length < 2) {
      if (chord.length === 1) {
         input_map_bind_button(map, action, chord[0]!);
      }

      return;
   }

   const chord_key = input_map_get_chord_key(chord);

   map.chord_action_map.set(chord_key, String(action));

   for (const key of chord) {
      map.keys_in_chords.add(key);
   }
}

/** maps a single physical axis input to an action */
export function input_map_bind_axis_single(
   map: ResourceInputMap,
   //
   action: Action,
   //
   physical_input: PhysicalKey
): void {
   map.axis_action_map.set(physical_input, String(action));
}

/** maps physical inputs to a 2d axis pair action */
export function input_map_bind_axis_pair(
   map: ResourceInputMap,
   //
   action: Action,
   //
   options: AxisPairBindOptions
): void {
   const binding = map.axis_pair_map.emplace(String(action));

   if (options.analog_x != null) {
      binding.x = options.analog_x;

      map.axis_action_map.set(options.analog_x, String(action));
   }

   if (options.analog_y != null) {
      binding.y = options.analog_y;

      map.axis_action_map.set(options.analog_y, String(action));
   }

   if (options.digital_up != null) {
      binding.up = options.digital_up;

      map.single_action_map.set(options.digital_up, String(action));
   }

   if (options.digital_down != null) {
      binding.down = options.digital_down;

      map.single_action_map.set(options.digital_down, String(action));
   }

   if (options.digital_left != null) {
      binding.left = options.digital_left;

      map.single_action_map.set(options.digital_left, String(action));
   }

   if (options.digital_right != null) {
      binding.right = options.digital_right;

      map.single_action_map.set(options.digital_right, String(action));
   }
}

/** maps a quick tap to an action */
export function input_map_bind_tap(
   map: ResourceInputMap,
   //
   action: Action,
   //
   physical_input: PhysicalKey,
   options?: TapHoldOpts
): void {
   const details = map.tap_action_map.emplace(physical_input);

   details.action = String(action);

   if (options?.timing_override) {
      fill_timing_override(details.timing_override, options.timing_override);
   }
}

export function input_map_bind_hold(
   map: ResourceInputMap,
   //
   action: Action,
   //
   physical_input: PhysicalKey,
   options?: TapHoldOpts
): void {
   const details = map.hold_action_map.emplace(physical_input);

   details.action = String(action);

   if (options?.timing_override) {
      fill_timing_override(details.timing_override, options.timing_override);
   }
}

export function input_map_bind_double_tap(
   map: ResourceInputMap,
   //
   action: Action,
   //
   physical_input: PhysicalKey,
   options?: TapHoldOpts
): void {
   const details = map.double_tap_action_map.emplace(physical_input);

   details.action = String(action);

   if (options?.timing_override) {
      fill_timing_override(details.timing_override, options.timing_override);
   }
}

function fill_timing_override(
   dest: MappingTimingOverride,
   //
   src: Partial<ResourceInputTimingConfig>
) {
   dest.has_override = true;

   if (src.max_tap_duration_ms != null) {
      dest.max_tap_duration_ms = src.max_tap_duration_ms;
   }

   if (src.min_hold_duration_ms != null) {
      dest.min_hold_duration_ms = src.min_hold_duration_ms;
   }

   if (src.max_double_tap_interval_ms != null) {
      dest.max_double_tap_interval_ms = src.max_double_tap_interval_ms;
   }
}

export function input_map_get_button_action(
   map: ResourceInputMap,
   //
   physical_input: PhysicalKey
): string | undefined {
   return map.single_action_map.get(physical_input);
}

export function input_map_get_chord_action(
   map: ResourceInputMap,
   //
   chord: Chord
): string | undefined {
   if (chord.length < 2) {
      return;
   }

   const chord_key = input_map_get_chord_key(chord);

   return map.chord_action_map.get(chord_key);
}

export function input_map_get_chord_action_by_key(
   map: ResourceInputMap,
   //
   chord_key: string
): string | undefined {
   return map.chord_action_map.get(chord_key);
}

export function input_map_get_axis_action(
   map: ResourceInputMap,
   //
   physical_input: PhysicalKey
): string | undefined {
   return map.axis_action_map.get(physical_input);
}

export function input_map_get_axis_pair_inputs(
   map: ResourceInputMap,
   //
   action: Action
): AxisPairBinding | undefined {
   return map.axis_pair_map.get(String(action));
}

export function input_map_get_tap_details(
   map: ResourceInputMap,
   //
   physical_input: PhysicalKey
): MappingDetails | undefined {
   return map.tap_action_map.get(physical_input);
}

export function input_map_get_hold_details(
   map: ResourceInputMap,
   //
   physical_input: PhysicalKey
): MappingDetails | undefined {
   return map.hold_action_map.get(physical_input);
}

export function input_map_get_double_tap_details(
   map: ResourceInputMap,
   //
   physical_input: PhysicalKey
): MappingDetails | undefined {
   return map.double_tap_action_map.get(physical_input);
}

export function input_map_is_key_in_chord(
   map: ResourceInputMap,
   //
   key: PhysicalKey
): boolean {
   return map.keys_in_chords.has(key);
}

export function input_map_get_chord_key(
   chord: Chord
): string {
   return [...chord].sort((a, b) => a - b).join('+');
}

export function input_map_get_all_chord_keys(
   map: ResourceInputMap
): IterableIterator<string> {
   return map.chord_action_map.keys();
}

export function input_map_clear(
   map: ResourceInputMap
): void {
   map.single_action_map.clear();
   map.chord_action_map.clear();
   map.axis_action_map.clear();
   map.axis_pair_map.clear();
   map.keys_in_chords.clear();
   map.tap_action_map.clear();
   map.hold_action_map.clear();
   map.double_tap_action_map.clear();
}