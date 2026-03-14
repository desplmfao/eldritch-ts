'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/ecs/resources/history.ts
 */

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, u32, map, blob, set } from '@eldritch-engine/type-utils/guerrero/markers';

import { Resource } from '@self/types/resource';
import type { Component } from '@self/types/component';
import type { HistoryAccessor } from '@self/types/history';

@Reflectable()
export class ResourceGlobalVersion extends Resource {
   /** monotonically increasing version counter for all structural/tracked changes */
   current_gvid: t<u32> = 1;
}

@Reflectable()
export class ResourceHistoryPolicy extends Resource {
   /** 
    * default history depth per component type id 
    * 
    * indexed by component_id
    */
   component_policies!: t<blob<u32>>;

   /**
    * specific history depth for a component on a specific entity
    * 
    * entity_id -> (max_versions[] - indexed by component_id)
    */
   entity_overrides!: t<map<u32, u32[]>>;

   /**
    * a set of component ids that have history enabled (depth > 0)
    *
    * used to optimize the capture system
    */
   active_component_ids!: t<set<u32>>;
}

@Reflectable()
export class ComponentHistoryStorage {
   /** 
    * the flattened ring buffer of component snapshots
    * 
    * access: data[(tick % depth) * stride + slot]
    */
   data!: t<Component[]>;

   /** 
    * validation array storing the exact world tick a snapshot was written
    * 
    * used to verify if a slot contains data for the requested tick or if it's stale/future data
    */
   meta_tick!: t<blob<u32>>;

   /**
    * validation array storing the entity id for the snapshot
    * 
    * used to verify ownership when slots are recycled
    */
   meta_entity!: t<blob<u32>>;

   /** max snapshots to keep per entity */
   depth!: t<u32>;

   /** 
    * current capacity (max entities) for this storage
    * 
    * grows dynamically as more entities need history
    */
   stride!: t<u32>;

   /** 
    * mapping: entity_index -> slot_id
    */
   entity_to_slot!: t<blob<u32>>;

   /** reverse mapping for recycling: slot_id -> entity_id */
   slot_to_entity!: t<blob<u32>>;

   /** stack of available slot_ids */
   free_slots!: t<u32[]>;
   /** next slot_id to assign if free_slots is empty */
   next_slot_id!: t<u32>;
}

@Reflectable()
export class ResourceComponentHistory extends Resource {
   /** component_id -> storage grid */
   buffers!: t<ComponentHistoryStorage[]>;

   /** 
    * cache for jit accessors 
    *
    * @internal 
    */
   accessors: (HistoryAccessor<Component> | undefined)[] = [];
}