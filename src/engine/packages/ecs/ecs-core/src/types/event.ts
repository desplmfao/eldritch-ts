'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/types/event.ts
 */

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