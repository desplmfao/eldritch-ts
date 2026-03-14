'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/input/input-core/src/api.ts
 */

import type { IWorld } from '@eldritch-engine/ecs-core/types/world';

import { ResourceInputMap } from '@self/ecs/resources/input_map';
import { ResourceActionState } from '@self/ecs/resources/action_state';
import { ResourceCurrentSchedule } from '@eldritch-engine/ecs-core/ecs/resources/core';
import { is_fixed_schedule, Schedule } from '@eldritch-engine/ecs-core/types/schedule';

import type { IWorldInput } from '@self/types/world_mixin';
import type { Action, AxisPairBindOptions, TapHoldOpts } from '@self/types/input';
import type { PhysicalKey, Chord } from '@self/types/physical_keys';
import type { DeviceId } from '@self/types/device';

import * as logic_map from '@self/logic/input_map';
import * as logic_state from '@self/logic/action_state';

export class WorldInput implements IWorldInput {
   z_$resource_input_map: ResourceInputMap;
   z_$resource_action_state: ResourceActionState;
   z_$resource_current_schedule: ResourceCurrentSchedule;

   constructor(
      world: IWorld
   ) {
      this.z_$resource_input_map = world.storage.get(ResourceInputMap)!;
      this.z_$resource_action_state = world.storage.get(ResourceActionState)!;
      this.z_$resource_current_schedule = world.storage.get(ResourceCurrentSchedule)!;
   }

   bind_button(action: Action, physical_input: PhysicalKey) {
      logic_map.input_map_bind_button(this.z_$resource_input_map, action, physical_input);
   }

   bind_chord(action: Action, chord: Chord) {
      logic_map.input_map_bind_chord(this.z_$resource_input_map, action, chord);
   }

   bind_axis_single(action: Action, physical_input: PhysicalKey) {
      logic_map.input_map_bind_axis_single(this.z_$resource_input_map, action, physical_input);
   }

   bind_axis_pair(action: Action, options: AxisPairBindOptions) {
      logic_map.input_map_bind_axis_pair(this.z_$resource_input_map, action, options);
   }

   bind_tap(action: Action, physical_input: PhysicalKey, options?: TapHoldOpts) {
      logic_map.input_map_bind_tap(this.z_$resource_input_map, action, physical_input, options);
   }

   bind_hold(action: Action, physical_input: PhysicalKey, options?: TapHoldOpts) {
      logic_map.input_map_bind_hold(this.z_$resource_input_map, action, physical_input, options);
   }

   bind_double_tap(action: Action, physical_input: PhysicalKey, options?: TapHoldOpts) {
      logic_map.input_map_bind_double_tap(this.z_$resource_input_map, action, physical_input, options);
   }

   get_button_action(physical_input: PhysicalKey) {
      return logic_map.input_map_get_button_action(this.z_$resource_input_map, physical_input);
   }

   get_chord_action(chord: Chord) {
      return logic_map.input_map_get_chord_action(this.z_$resource_input_map, chord);
   }

   get_chord_action_by_key(chord_key: string) {
      return logic_map.input_map_get_chord_action_by_key(this.z_$resource_input_map, chord_key);
   }

   get_axis_action(physical_input: PhysicalKey) {
      return logic_map.input_map_get_axis_action(this.z_$resource_input_map, physical_input);
   }

   get_axis_pair_inputs(action: Action) {
      return logic_map.input_map_get_axis_pair_inputs(this.z_$resource_input_map, action);
   }

   get_tap_details(physical_input: PhysicalKey) {
      return logic_map.input_map_get_tap_details(this.z_$resource_input_map, physical_input);
   }

   get_hold_details(physical_input: PhysicalKey) {
      return logic_map.input_map_get_hold_details(this.z_$resource_input_map, physical_input);
   }

   get_double_tap_details(physical_input: PhysicalKey) {
      return logic_map.input_map_get_double_tap_details(this.z_$resource_input_map, physical_input);
   }

   is_key_in_chord(key: PhysicalKey) {
      return logic_map.input_map_is_key_in_chord(this.z_$resource_input_map, key);
   }

   clear_bindings() {
      logic_map.input_map_clear(this.z_$resource_input_map);
   }

   pressed(action: Action, device_id: DeviceId) {
      return logic_state.action_state_pressed(this.z_$resource_action_state, action, device_id);
   }

   just_pressed(action: Action, device_id: DeviceId) {
      return logic_state.action_state_just_pressed(this.z_$resource_action_state, action, device_id, this.z_$should_use_latched_state());
   }

   just_released(action: Action, device_id: DeviceId) {
      return logic_state.action_state_just_released(this.z_$resource_action_state, action, device_id, this.z_$should_use_latched_state());
   }

   value(action: Action, device_id: DeviceId) {
      return logic_state.action_state_value(this.z_$resource_action_state, action, device_id);
   }

   axis_pair(action: Action, device_id: DeviceId) {
      return logic_state.action_state_axis_pair(this.z_$resource_action_state, action, device_id);
   }

   just_tapped(action: Action, device_id: DeviceId) {
      return logic_state.action_state_just_tapped(this.z_$resource_action_state, action, device_id);
   }

   just_double_tapped(action: Action, device_id: DeviceId) {
      return logic_state.action_state_just_double_tapped(this.z_$resource_action_state, action, device_id);
   }

   is_holding(action: Action, device_id: DeviceId) {
      return logic_state.action_state_is_holding(this.z_$resource_action_state, action, device_id);
   }

   just_started_holding(action: Action, device_id: DeviceId) {
      return logic_state.action_state_just_started_holding(this.z_$resource_action_state, action, device_id);
   }

   just_stopped_holding(action: Action, device_id: DeviceId) {
      return logic_state.action_state_just_stopped_holding(this.z_$resource_action_state, action, device_id);
   }

   any_pressed(action: Action) {
      return logic_state.action_state_any_pressed(this.z_$resource_action_state, action);
   }

   any_just_pressed(action: Action) {
      return logic_state.action_state_any_just_pressed(this.z_$resource_action_state, action, this.z_$should_use_latched_state());
   }

   any_just_released(action: Action) {
      return logic_state.action_state_any_just_released(this.z_$resource_action_state, action, this.z_$should_use_latched_state());
   }

   get_highest_value(action: Action) {
      return logic_state.action_state_get_highest_value(this.z_$resource_action_state, action);
   }

   get_first_axis_pair(action: Action) {
      return logic_state.action_state_get_first_axis_pair(this.z_$resource_action_state, action);
   }

   get_active_devices(action: Action) {
      return logic_state.action_state_get_active_devices(this.z_$resource_action_state, action);
   }

   clear_state() {
      logic_state.action_state_clear(this.z_$resource_action_state);
   }

   /**
    * helper to decide if we should look at latched frame state or strict tick state
    *
    * @internal
    */
   z_$should_use_latched_state(): boolean {
      const schedule = this.z_$resource_current_schedule.data;

      return !is_fixed_schedule(schedule ?? Schedule.RenderUpdate);
   }
}