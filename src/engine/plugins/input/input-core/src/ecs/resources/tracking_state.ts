'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/input/input-core/src/ecs/resources/tracking_state.ts
 */

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, map, set, str, f64, bool } from '@eldritch-engine/type-utils/guerrero/markers';

import { Resource } from '@eldritch-engine/ecs-core/types/resource';

@Reflectable()
export class PhysicalInputTimingState {
   /** */
   press_start_time: t<f64> = 0;
   /** */
   last_release_time: t<f64> = 0;
   /** */
   tap_detected_time: t<f64> = 0;
   /** */
   hold_triggered: t<bool> = false;
   /** */
   currently_pressed: t<bool> = false;
}

/**
 * stores internal state required for advanced input features like double-taps and holds
 */
@Reflectable()
export class ResourceInputTrackingState extends Resource {
   /** maps `${physical_key}:${device_id}` to timing state */
   physical_input_tracker!: t<map<str, PhysicalInputTimingState>>;

   /** keys currently suppressed by a higher priority action (like a chord) */
   suppressed_keys!: t<set<str>>;

   /** formatted strings `${action}:${device_id}` of taps detected this frame */
   taps_this_tick!: t<set<str>>;

   /** formatted strings `${action}:${device_id}` of double taps detected this frame */
   double_taps_this_tick!: t<set<str>>;

   /** formatted strings `${action}:${device_id}` of holds started this frame */
   hold_starts_this_tick!: t<set<str>>;

   /** formatted strings `${action}:${device_id}` of holds stopped this frame */
   hold_stops_this_tick!: t<set<str>>;
}