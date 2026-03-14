'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/input/input-core/src/types/world_mixin.ts
 */

import type { Action, AxisPairBindOptions, TapHoldOpts } from '@self/types/input';
import type { PhysicalKey, Chord } from '@self/types/physical_keys';
import type { DeviceId } from '@self/types/device';

import type { AxisPairBinding, MappingDetails } from '@self/ecs/resources/input_map';

export interface IWorldInput {
   /**
    * maps a single physical button press to a logical action
    *
    * @param action the logical action to trigger
    * @param physical_input the physical key that triggers it
    */
   bind_button(action: Action, physical_input: PhysicalKey): void;

   /**
    * maps a simultaneous combination of keys to a logical action
    *
    * @param action the logical action to trigger
    * @param chord an array of physical keys that must be pressed together
    */
   bind_chord(action: Action, chord: Chord): void;

   /**
    * maps a physical axis input (like mouse movement) to a logical action
    *
    * @param action the logical action
    * @param physical_input the physical axis key
    */
   bind_axis_single(action: Action, physical_input: PhysicalKey): void;

   /**
    * maps a set of digital keys (wasd) or analog axes to a 2d vector action
    *
    * useful for movement or camera look controls
    *
    * @param action the logical action to trigger
    * @param options configuration defining which inputs map to up/down/left/right or x/y axes
    */
   bind_axis_pair(action: Action, options: AxisPairBindOptions): void;

   /**
    * maps a quick press-and-release to an action
    *
    * @param action the logical action to trigger
    * @param physical_input the physical key to watch for taps
    * @param options optional timing overrides for max tap duration
    */
   bind_tap(action: Action, physical_input: PhysicalKey, options?: TapHoldOpts): void;

   /**
    * maps holding a button for a specific duration to an action
    *
    * @param action the logical action to trigger
    * @param physical_input the physical key to watch for holds
    * @param options optional timing overrides for min hold duration
    */
   bind_hold(action: Action, physical_input: PhysicalKey, options?: TapHoldOpts): void;

   /**
    * maps a rapid double press to an action
    *
    * @param action the logical action to trigger
    * @param physical_input the physical key to watch for double taps
    * @param options optional timing overrides for max interval between taps
    */
   bind_double_tap(action: Action, physical_input: PhysicalKey, options?: TapHoldOpts): void;

   /**
    * retrieves the logical action bound to a specific single button
    *
    * @param physical_input the physical key to look up
    * @returns the action name if bound, otherwise undefined
    */
   get_button_action(physical_input: PhysicalKey): string | undefined;

   /**
    * retrieves the logical action bound to a specific chord array
    *
    * @param chord the array of physical keys composing the chord
    * @returns the action name if bound, otherwise undefined
    */
   get_chord_action(chord: Chord): string | undefined;

   /**
    * retrieves the logical action bound to a specific chord string key
    *
    * @param chord_key the sorted, plus-joined string representation of the chord
    *
    * @returns the action name if bound, otherwise undefined
    */
   get_chord_action_by_key(chord_key: string): string | undefined;

   /**
    * retrieves the logical action bound to a specific single axis
    *
    * @param physical_input the physical axis key to look up
    *
    * @returns the action name if bound, otherwise undefined
    */
   get_axis_action(physical_input: PhysicalKey): string | undefined;

   /**
    * retrieves the binding configuration for a 2d axis pair action
    *
    * @param action the logical action to look up
    *
    * @returns the axis pair binding configuration if found
    */
   get_axis_pair_inputs(action: Action): AxisPairBinding | undefined;

   /**
    * retrieves configuration details for a tap binding
    *
    * @param physical_input the physical key associated with the tap binding
    *
    * @returns the mapping details (action name, timing overrides) if found
    */
   get_tap_details(physical_input: PhysicalKey): MappingDetails | undefined;

   /**
    * retrieves configuration details for a hold binding
    *
    * @param physical_input the physical key associated with the hold binding
    *
    * @returns the mapping details (action name, timing overrides) if found
    */
   get_hold_details(physical_input: PhysicalKey): MappingDetails | undefined;

   /**
    * retrieves configuration details for a double-tap binding
    *
    * @param physical_input the physical key associated with the double-tap binding
    *
    * @returns the mapping details (action name, timing overrides) if found
    */
   get_double_tap_details(physical_input: PhysicalKey): MappingDetails | undefined;

   /**
    * checks if a specific physical key is currently part of any registered chord
    *
    * used internally to prevent single key presses from firing when they are part of a chord
    *
    * @param key the physical key to check
    *
    * @returns true if the key is used in any chord
    */
   is_key_in_chord(key: PhysicalKey): boolean;

   /**
    * removes all registered bindings from the input map
    */
   clear_bindings(): void;

   /**
    * checks if an action is currently held down on a specific device
    *
    * @param action the logical action to check
    * @param device_id the specific device to check
    *
    * @returns true if the action is currently pressed
    */
   pressed(action: Action, device_id: DeviceId): boolean;

   /**
    * checks if an action started being held down during this frame
    *
    * @param action the logical action to check
    * @param device_id the specific device to check
    *
    * @returns true if the action was just pressed this tick
    */
   just_pressed(action: Action, device_id: DeviceId): boolean;

   /**
    * checks if an action stopped being held down during this frame
    *
    * @param action the logical action to check
    * @param device_id the specific device to check
    *
    * @returns true if the action was just released this tick
    */
   just_released(action: Action, device_id: DeviceId): boolean;

   /**
    * gets the analog value of an action (0-1 for buttons, variable for axes)
    *
    * @param action the logical action to check
    * @param device_id the specific device to check
    *
    * @returns the numeric value of the input
    */
   value(action: Action, device_id: DeviceId): number;

   /**
    * gets the [x, y] values for an axis pair action
    *
    * @param action the logical action to check
    * @param device_id the specific device to check
    *
    * @returns a tuple [x, y] representing the combined axis values, or undefined if no data exists
    */
   axis_pair(action: Action, device_id: DeviceId): [number, number] | undefined;

   /**
    * checks if a tap gesture was completed this frame
    *
    * @param action the logical action to check
    * @param device_id the specific device to check
    *
    * @returns true if a tap was detected this tick
    */
   just_tapped(action: Action, device_id: DeviceId): boolean;

   /**
    * checks if a double-tap gesture was completed this frame
    *
    * @param action the logical action to check
    * @param device_id the specific device to check
    *
    * @returns true if a double-tap was detected this tick
    */
   just_double_tapped(action: Action, device_id: DeviceId): boolean;

   /**
    * checks if a hold gesture is currently active (duration requirement met)
    *
    * @param action the logical action to check
    * @param device_id the specific device to check
    *
    * @returns true if the hold is active
    */
   is_holding(action: Action, device_id: DeviceId): boolean;

   /**
    * checks if a hold gesture transitioned to active state this frame
    *
    * @param action the logical action to check
    * @param device_id the specific device to check
    *
    * @returns true if the hold threshold was just crossed this tick
    */
   just_started_holding(action: Action, device_id: DeviceId): boolean;

   /**
    * checks if a hold gesture ended (was released) this frame
    *
    * @param action the logical action to check
    * @param device_id the specific device to check
    *
    * @returns true if the hold was released this tick
    */
   just_stopped_holding(action: Action, device_id: DeviceId): boolean;

   /**
    * checks if *any* device is currently pressing the action
    *
    * @param action the logical action to check
    *
    * @returns true if at least one device is pressing the action
    */
   any_pressed(action: Action): boolean;

   /**
    * checks if *any* device just pressed the action this frame
    *
    * @param action the logical action to check
    *
    * @returns true if at least one device just pressed the action
    */
   any_just_pressed(action: Action): boolean;

   /**
    * checks if *any* device just released the action this frame
    *
    * @param action the logical action to check
    *
    * @returns true if at least one device just released the action
    */
   any_just_released(action: Action): boolean;

   /**
    * resolves the highest absolute value for an action across all active devices
    *
    * useful when multiple controllers are mapped to the same player action
    *
    * @param action the logical action to check
    *
    * @returns an object containing the highest value and the device id that produced it, or undefined if no input
    */
   get_highest_value(action: Action): { value: number; device_id: DeviceId } | undefined;

   /**
    * gets the first available axis pair input from any active device
    *
    * @param action the logical action to check
    *
    * @returns an object containing the [x, y] pair and the device id, or undefined if no input
    */
   get_first_axis_pair(action: Action): { pair: [number, number]; device_id: DeviceId } | undefined;

   /**
    * returns a list of all device ids currently activating this action
    * 
    * @param action the logical action to check
    *
    * @returns an array of device ids
    */
   get_active_devices(action: Action): DeviceId[];

   /**
    * resets all internal input state (presses, values, timing) but keeps bindings intact
    */
   clear_state(): void;
}

/**
 * adds input specific methods to the world interface
 * 
 * @internal
 */
export interface IWorldMixin {
   /**
    * access to the input plugins bindings and state
    */
   readonly input: IWorldInput;
}