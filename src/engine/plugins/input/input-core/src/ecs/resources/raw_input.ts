import { Reflectable, ReflectProperty } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, arr, map, bool } from '@eldritch-engine/type-utils/guerrero/markers';

import { Resource } from '@eldritch-engine/ecs-core/types/resource';

import { RawInputEvent } from '@self/types/input';
import { PhysicalKey } from '@self/types/physical_keys';

/** buffering resource for raw input events from platform-specific systems*/
@Reflectable()
export class ResourceRawInput extends Resource {
   /** the queue of raw events collected since the last frame */
   events!: t<RawInputEvent[]>;

   /** 
    * current physical state of keys (for immediate polling if needed by custom systems)
    *
    * updated by the processing system 
    */
   active_physical_keys!: t<map<PhysicalKey, bool>>;
}