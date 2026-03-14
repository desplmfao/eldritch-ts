'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/ecs/systems/events/collaring/tags.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';
import { shallow_clone } from '@eldritch-engine/utils/std/object';

import type { IWorld } from '@self/types/world';
import { System } from '@self/types/system';
import type { EventReader, Res } from '@self/types/markers';
import { type ComponentConstructor, MAX_COMPONENT_TYPES } from '@self/types/component';

import { ComponentTag } from '@self/ecs/components/collaring/tag';
import { ComponentCollar } from '@self/ecs/components/collaring/collar';

import {
   ResourceComponentLastWriteTick,
   ResourceWorldTick
} from '@self/ecs/resources/core';

import { EventComponentAdded, EventComponentRemoved } from '@self/ecs/events/core_events';

import { get_component_id } from '@self/registries';

export class SystemTagAdded extends System {
   async update(
      world: IWorld,
      //
      events: EventReader<EventComponentAdded>,
      //
      component_last_write_tick: Res<ResourceComponentLastWriteTick>,
      //
      world_tick: Res<ResourceWorldTick>
   ): Promise<void> {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      const collar_id = get_component_id(ComponentCollar);

      for (const event of events) {
         if (!(event.component instanceof ComponentTag)) {
            continue;
         }

         const entity_id = event.entity_id;
         const added_component = event.component as ComponentTag;

         const collar = world.component_get(entity_id, ComponentCollar);

         if (!collar) {
            continue;
         }

         const tag_id = get_component_id(added_component.constructor as ComponentConstructor);

         if (collar.associated_tag_ids.includes(tag_id)) {
            logger.trace(`entity '${entity_id}': tag id '${tag_id}' is already on ${ComponentCollar.name}. no update needed`);

            continue;
         }

         logger.trace(`entity '${entity_id}': adding tag id '${tag_id}' to collar`);

         collar.associated_tag_ids.push(tag_id);

         /// #if IS_SAFETY_ENABLED
         if (collar_id >= MAX_COMPONENT_TYPES) {
            const message = `component id ${collar_id} exceeds MAX_COMPONENT_TYPES`;

            logger.critical(message);
            throw new Error(message);
         }
         /// #endif

         component_last_write_tick.data[collar_id] = world_tick.data;
      }
   }
}

export class SystemTagRemoved extends System {
   async update(
      world: IWorld,
      //
      events: EventReader<EventComponentRemoved>,
      //
      component_last_write_tick: Res<ResourceComponentLastWriteTick>,
      //
      world_tick: Res<ResourceWorldTick>
   ): Promise<void> {
      const logger = default_logger.get_namespaced_logger('<namespace>');
      const collar_id = get_component_id(ComponentCollar);

      for (const event of events) {
         if (event.is_overwrite) {
            continue;
         }

         const entity_id = event.entity_id;
         const removed_component = event.component;

         if (
            !(removed_component instanceof ComponentTag)
            || !world.entity_is_alive(entity_id)
         ) {
            continue;
         }

         const collar = world.component_get(entity_id, ComponentCollar);

         if (!collar) {
            continue;
         }

         const tag_id = get_component_id(removed_component.constructor as ComponentConstructor);

         const index = collar.associated_tag_ids.indexOf(tag_id);

         if (index === -1) {
            logger.trace(`entity '${entity_id}': tag id '${tag_id}' was not on the collar. no update needed`);

            continue;
         }

         logger.trace(`entity '${entity_id}': removing tag id '${tag_id}' from ${ComponentCollar.name}`);

         collar.associated_tag_ids.splice(index, 1);

         /// #if IS_SAFETY_ENABLED
         if (collar_id >= MAX_COMPONENT_TYPES) {
            const message = `component id ${collar_id} exceeds MAX_COMPONENT_TYPES`;

            logger.critical(message);
            throw new Error(message);
         }
         /// #endif

         component_last_write_tick.data[collar_id] = world_tick.data;
      }
   }
}