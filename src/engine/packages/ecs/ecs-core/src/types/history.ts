'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/types/history.ts
 */

import type { EntityId } from '@self/types/entity';
import type { Component, ComponentConstructor } from '@self/types/component';

export interface HistoryAccessor<C extends Component> {
   /**
    * retrieves the state of a component exactly as it was at a specific tick (or the closest past state)
    * 
    * @param entity_id - the entity to query
    * @param tick - the absolute world tick to retrieve
    */
   get(entity_id: EntityId, tick: number): C | undefined;

   /**
    * iterates over the history of a component for an entity, from newest to oldest
    * 
    * @param entity_id - the entity to query
    * @param callback - invoked for every valid snapshot found
    */
   each(
      entity_id: EntityId,
      callback: (tick: number, gvid: number, data: C) => void
   ): void;
}

export interface IWorldHistory {
   /**
    * creates a high-performance accessor for a specific component type
    * 
    * use this when querying history in hot loops to hoist setup costs out of the iteration
    */
   get_accessor<C extends Component>(
      ctor: ComponentConstructor<C>
   ): HistoryAccessor<C> | undefined;

   /**
    * configures the global history retention for a specific component type
    *
    * @param depth - number of past versions to keep, 0 disables history
    */
   configure_component(
      ctor: ComponentConstructor,
      depth: number
   ): void;

   /**
    * configures history retention for a specific component on a specific entity
    *
    * overrides the global policy
    */
   configure_entity(
      entity: EntityId,
      ctor: ComponentConstructor,
      depth: number
   ): void;
}