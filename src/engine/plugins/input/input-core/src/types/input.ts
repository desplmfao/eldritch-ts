'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/input/input-core/src/types/input.ts
 */

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, bool, f32, f64, fixed_arr, i32, u32 } from '@eldritch-engine/type-utils/guerrero/markers';

import type { PhysicalKey } from '@self/types/physical_keys';

import type { ResourceInputTimingConfig } from '@self/ecs/resources/input_timing_config';

/**
 * represents a logical game action
 *
 * can be a string, number, or symbol defined by the user
 */
export type Action = string | number;

/**
 * represents a physical input
 */
export type PhysicalInput = PhysicalKey;

/** represents the state of a single game action */
@Reflectable()
export class ActionData {
   /** is the action currently considered active/pressed? (based on raw input) */
   pressed: t<bool> = false;

   /** was the action just pressed in the current tick? (based on raw input) */
   just_pressed: t<bool> = false;

   /**
    * was the action pressed at any point during the current frame accumulation?
    *
    * this persists across subticks and is cleared only at the start of the next major frame
    */
   just_pressed_latched: t<bool> = false;

   /** was the action just released in the current tick? (based on raw input) */
   just_released: t<bool> = false;

   /**
    * was the action released at any point during the current frame accumulation?
    *
    * this persists across subticks and is cleared only at the start of the next major frame
    */
   just_released_latched: t<bool> = false;

   /** the analog value of the action, 0 or 1 for buttons */
   value: t<f32> = 0;

   /** for paired axes */
   axis_pair!: t<fixed_arr<f32, 2>>;

   /** timestamp of the last event that updated this action state */
   timestamp: t<f64> = 0;

   /** a list of microseconds offsets from the start of the current tick for every state change that occurred during this frame */
   subtick_offsets!: t<u32[]>;

   /** was the tap action triggered this tick? */
   just_tapped: t<bool> = false;

   /** was the double-tap action triggered this tick? */
   just_double_tapped: t<bool> = false;

   /** is the hold action currently active? */
   is_holding: t<bool> = false;

   /** did the hold action begin this tick? */
   just_started_holding: t<bool> = false;

   /** did the hold action end this tick? (release after hold duration met) */
   just_stopped_holding: t<bool> = false;
}

/** represents a raw input event captured by an adapter */
@Reflectable()
export class RawInputEvent {
   /** the physical input identifier */
   physical_input!: t<PhysicalKey>;

   /** the state of the input */
   pressed: t<bool> = false;

   /** the analog value */
   value: t<f32> = 0;

   /** timestamp of the raw event */
   timestamp: t<f64> = 0;

   /** */
   device_id: t<i32> = 0;
}

/** */
export interface AxisPairBindOptions {
   /** */
   analog_x?: PhysicalKey;
   /** */
   analog_y?: PhysicalKey;

   /** */
   digital_up?: PhysicalKey;
   /** */
   digital_down?: PhysicalKey;
   /** */
   digital_left?: PhysicalKey;
   /** */
   digital_right?: PhysicalKey;
}

/** */
export interface TapHoldOpts {
   /** */
   timing_override?: Partial<ResourceInputTimingConfig>;
}