import { Resource } from '@eldritch-engine/ecs-core/types/resource';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class ResourceInputTimingConfig extends Resource {
   /** maximum duration (milliseconds) for a press to qualify as a tap */
   max_tap_duration_ms: t<u32> = 200;

   /** minimum duration (milliseconds) a press must be held to qualify as a hold */
   min_hold_duration_ms: t<u32> = 300;

   /** maximum interval (milliseconds) between the release of the first tap and the press of the second tap for a double-tap */
   max_double_tap_interval_ms: t<u32> = 300;
}