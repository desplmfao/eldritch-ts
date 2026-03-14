'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/input/input-core/src/ecs/resources/input_map.ts
 */

import { Resource } from '@eldritch-engine/ecs-core/types/resource';

import { Reflectable, ReflectProperty } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, str, u32, bool, map, set } from '@eldritch-engine/type-utils/guerrero/markers';
import { PhysicalKey } from '@self/types/physical_keys';

@Reflectable()
export class AxisPairBinding {
   /** analog x axis */
   @ReflectProperty({ enum_base_type: 'u16' })
   x!: t<PhysicalKey>;
   /** analog y axis */
   @ReflectProperty({ enum_base_type: 'u16' })
   y!: t<PhysicalKey>;

   /** digital positive x */
   @ReflectProperty({ enum_base_type: 'u16' })
   right!: t<PhysicalKey>;
   /** digital negative x */
   @ReflectProperty({ enum_base_type: 'u16' })
   left!: t<PhysicalKey>;
   /** digital positive y */
   @ReflectProperty({ enum_base_type: 'u16' })
   up!: t<PhysicalKey>;
   /** digital negative y */
   @ReflectProperty({ enum_base_type: 'u16' })
   down!: t<PhysicalKey>;
}

@Reflectable()
export class MappingTimingOverride {
   /** */
   has_override: t<bool> = false;
   /** */
   max_tap_duration_ms: t<u32> = 0;
   /** */
   min_hold_duration_ms: t<u32> = 0;
   /** */
   max_double_tap_interval_ms: t<u32> = 0;
}

@Reflectable()
export class MappingDetails {
   /** */
   action!: t<str>;
   /** */
   timing_override!: t<MappingTimingOverride>;
}

@Reflectable()
export class ResourceInputMap extends Resource {
   /** maps a single key to an action */
   single_action_map!: t<map<PhysicalKey, str>>;

   /** */
   chord_action_map!: t<map<str, str>>;

   /** */
   axis_action_map!: t<map<PhysicalKey, str>>;

   /** */
   axis_pair_map!: t<map<str, AxisPairBinding>>;

   /** */
   keys_in_chords!: t<set<PhysicalKey>>;

   /** */
   tap_action_map!: t<map<PhysicalKey, MappingDetails>>;
   /** */
   hold_action_map!: t<map<PhysicalKey, MappingDetails>>;
   /** */
   double_tap_action_map!: t<map<PhysicalKey, MappingDetails>>;
}