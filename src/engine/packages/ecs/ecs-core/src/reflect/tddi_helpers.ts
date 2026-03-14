'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/reflect/tddi_helpers.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { Struct } from '@eldritch-engine/type-utils/guerrero/struct';

import type { IWorld } from '@self/types/world';
import type { Resource, ResourceConstructor } from '@self/types/resource';

import { ResourceCurrentSchedule } from '@self/ecs/resources/core';

/** @internal */
export function z_$tddi_get_res<T extends ResourceConstructor<Resource>>(
   world: IWorld,
   //
   ctor: T
): T {
   const res = world.storage.get(ctor);

   if (!res) {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      {
         const message = `required resource '${ctor.name}' not found in world storage`;

         logger.critical(message);
         throw new Error(message);
      }
   }

   return res;
}

/** @internal */
export function z_$tddi_get_event_writer<T extends Struct>(
   world: IWorld,
   //
   event_ctor: new () => T
) {
   const current_schedule = world.storage.get(ResourceCurrentSchedule)!.data;

   if (current_schedule == null) {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      {
         const message = `attempted to write events for '${event_ctor.name}' outside of a running schedule`;

         logger.critical(message);
         throw new Error(message);
      }
   }

   return world.storage_backend.event_get_writer(event_ctor, current_schedule);
}