'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/ecs/resources/core.ts
 */

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { bool, f32, map, set, sparseset, str, t, u32, blob } from '@eldritch-engine/type-utils/guerrero/markers';

import { Resource } from '@self/types/resource';
import type { Schedule } from '@self/types/schedule';

@Reflectable()
export class ResourceEntitiesDeleted extends Resource {
   /** */
   data!: t<sparseset>;
}

@Reflectable()
export class ResourceComponentEntities extends Resource {
   /** map of component_id to entities that have it */
   data!: t<map<u32, sparseset>>;
}

@Reflectable()
export class ResourceComponentLastWriteTick extends Resource {
   /** flat array indexed by component_id storing the world tick of the last write */
   data!: t<blob<u32>>;
}

// TODO: rewrite to use type id instead of name
@Reflectable()
export class ResourceCheckDependsComponent extends Resource {
   /** cache for system validation: system_name -> set of component_ids it depends on */
   data!: t<map<str, set<u32>>>;
}

// TODO: rewrite to use type id instead of name
@Reflectable()
export class ResourceCheckDependsSystem extends Resource {
   /** */
   data!: t<map<str, set<str>>>;
}

// TODO: rewrite to use type id instead of name
@Reflectable()
export class ResourceSystemLastWriteTick extends Resource {
   /** */
   data!: t<map<str, u32>>;
}

@Reflectable()
export class ResourceWorldTick extends Resource {
   /** */
   data!: t<u32>;
}

@Reflectable()
export class ResourceDeltaTimeLogical extends Resource {
   /** */
   data: t<f32> = -1;
}

@Reflectable()
export class ResourceDeltaTimeLogicalReal extends Resource {
   /** */
   data: t<f32> = -1;

   /** */
   is_fallback: t<bool> = false;
}

@Reflectable()
export class ResourceDeltaTimeRender extends Resource {
   /** */
   data: t<f32> = -1;
}

@Reflectable()
export class ResourceDeltaTimeRenderReal extends Resource {
   /** */
   data: t<f32> = -1;

   /** */
   is_fallback: t<bool> = false;
}

@Reflectable()
export class ResourceCurrentSchedule extends Resource {
   /** */
   data?: Schedule;
}

@Reflectable()
export class StateContainer {
   /** the current value of the state machine */
   current: t<u32> = 0;
   /** the value prior to the last transition */
   previous: t<u32> = 0;
   /** the world tick when the last transition occurred */
   change_tick: t<u32> = 0;
}

@Reflectable()
export class ResourceStateRegistry extends Resource {
   /** maps state_machine_id to its container */
   states!: t<map<u32, StateContainer>>;
}