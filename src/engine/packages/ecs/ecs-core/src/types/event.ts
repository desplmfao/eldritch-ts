import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { Struct } from '@eldritch-engine/type-utils/guerrero/struct';

export type EventConstructor<E extends Event = Event> =
   (new (...args: any[]) => E)
   & {
      /** injected by build system: [AbstractBaseConstructor, NumericId, ...] */
      z_$ids?: (EventConstructor | number)[];
      /** runtime cache for the resolved event id */
      z_$cached_id?: number;
   };

/** base class for all events */
@Reflectable()
export abstract class Event extends Struct {
}