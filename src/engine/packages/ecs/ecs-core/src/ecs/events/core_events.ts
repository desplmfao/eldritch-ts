'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/ecs/events/core_events.ts
 */

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import type { bool, ref, str, t, u32 } from '@eldritch-engine/type-utils/guerrero/markers';

import { Event } from '@self/types/event';

import type { Component } from '@self/types/component';
import type { EntityId } from '@self/types/entity';
import type { Schedule } from '@self/types/schedule';
import type { Resource } from '@self/types/resource';

@Reflectable()
export class EventEntityCreated extends Event {
   /** */
   entity_id!: t<EntityId>;
}

@Reflectable()
export class EventEntityDeleted extends Event {
   /** */
   entity_id!: t<EntityId>;
}

@Reflectable()
export class EventEntityParentSet extends Event {
   /** */
   child_id!: t<EntityId>;
   /** */
   new_parent_id?: t<EntityId>;
   /** */
   old_parent_id?: t<EntityId>;
}

@Reflectable()
export class EventEntityChildAdded extends Event {
   /** */
   parent_id!: t<EntityId>;
   /** */
   child_id!: t<EntityId>;
}

@Reflectable()
export class EventEntityChildRemoved extends Event {
   /** */
   parent_id!: t<EntityId>;
   /** */
   child_id!: t<EntityId>;
}

@Reflectable()
export class EventComponentAdded extends Event {
   /** */
   entity_id!: t<EntityId>;
   /** */
   component!: t<ref<Component>>;
   /** */
   overwritten_component?: t<ref<Component>>;

   override free() {
      if (this.component) {
         this.component.free?.();
         this.z_$allocator!.free(this.component.z_$byte_offset);
      }

      // overwritten_component owned and freed by EventComponentRemoved
   }
}

@Reflectable()
export class EventComponentRemoved extends Event {
   /** */
   entity_id!: t<EntityId>;
   /** */
   component!: t<ref<Component>>;
   /** */
   is_overwrite!: t<bool>;

   override free() {
      if (this.component) {
         this.component.free?.();
         this.z_$allocator!.free(this.component.z_$byte_offset);
      }
   }
}

@Reflectable()
export class EventResourceAdded extends Event {
   /** */
   resource!: t<ref<Resource>>;
   /** */
   overwritten_resource?: t<ref<Resource>>;

   override free() {
      // overwritten_resource owned and freed by EventResourceRemoved
   }
}

@Reflectable()
export class EventResourceRemoved extends Event {
   /** */
   resource!: t<ref<Resource>>;
   /** */
   is_overwrite!: t<bool>;

   override free() {
      if (this.resource) {
         this.resource.free?.();
         this.z_$allocator!.free(this.resource.z_$byte_offset);
      }
   }
}

@Reflectable()
export class EventSystemInitialized extends Event {
   /** */
   system_name!: t<str>;
}

@Reflectable()
export class EventSystemCreated extends Event {
   /** */
   system_name!: t<str>;
}

@Reflectable()
export class EventSystemCleaned extends Event {
   /** */
   system_name!: t<str>;
}

@Reflectable()
export class EventSystemStarted extends Event {
   /** */
   system_name!: t<str>;
}

@Reflectable()
export class EventSystemStopped extends Event {
   /** */
   system_name!: t<str>;
}

@Reflectable()
export class EventPluginAdded extends Event {
   /** */
   plugin_name!: t<str>;
}

@Reflectable()
export class EventPluginCleanup extends Event {
   /** */
   plugin_name!: t<str>;
}

@Reflectable()
export class EventScheduleStarted extends Event {
   /** */
   schedule!: t<Schedule>;
}

@Reflectable()
export class EventScheduleEnded extends Event {
   /** */
   schedule!: t<Schedule>;
}

@Reflectable()
export class EventStateChanged extends Event {
   /** */
   state_id!: t<u32>;
   /** */
   previous_value!: t<u32>;
   /** */
   current_value!: t<u32>;
}