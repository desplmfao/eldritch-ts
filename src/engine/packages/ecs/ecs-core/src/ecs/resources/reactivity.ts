'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/ecs/resources/reactivity.ts
 */

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, t, blob } from '@eldritch-engine/type-utils/guerrero/markers';
import { Struct } from '@eldritch-engine/type-utils/guerrero/struct';

import { Resource } from '@self/types/resource';
import type { EntityId } from '@self/types/entity';

/** 
 * a hierarchical bitset for tracking entity changes
 */
@Reflectable()
export class ReactiveBitset extends Struct {
   /** hierarchical summary: 1 bit represents 32 leaf bits (1024 entities) */
   summary!: t<blob<u32>>;

   /** leaves: 1 bit per entity id */
   leafs!: t<blob<u32>>;

   /** 
    * marks an entity as having a specific change 
    * 
    * @param entity_id the unique id of the entity
    */
   set(entity_id: number): void {
      const leaf_idx = entity_id >>> 5;
      this.leafs[leaf_idx]! |= (1 << (entity_id & 31));

      const sum_idx = leaf_idx >>> 5;
      this.summary[sum_idx]! |= (1 << (leaf_idx & 31));
   }

   /**
    * checks if an entity bit is set
    */
   get(entity_id: number): boolean {
      const leaf_idx = entity_id >>> 5;

      return (this.leafs[leaf_idx]! & (1 << (entity_id & 31))) !== 0;
   }

   /**
    * clears the mark for a specific entity
    */
   unset(entity_id: number): void {
      const leaf_idx = entity_id >>> 5;

      this.leafs[leaf_idx]! &= ~(1 << (entity_id & 31));
   }

   /** 
    * resets all bits to zero for the next cycle
    */
   clear(): void {
      this.summary.fill(0);
      this.leafs.fill(0);
   }
}

/**
 * a fallback nop bitset used for component instances that are not attached to an active entity
 */
export const MOCK_BITSET = {
   summary: new Uint32Array(0),
   leafs: new Uint32Array(0),
   z_$is_sink: true,
   set: (_: EntityId) => { },
   unset: (_: EntityId) => { },
   clear: () => { },
   get: () => false
} as unknown as ReactiveBitset;

/**
 * master registry responsible for managing all reactive change-tracking bitsets
 */
@Reflectable()
export class ResourceReactiveRegistry extends Resource {
   /** arrays of bitsets indexed by component id tracking which entities had them added this tick */
   components_added!: t<ReactiveBitset[]>;

   /** arrays of bitsets indexed by component id tracking which entities had them modified this tick */
   components_mutated!: t<ReactiveBitset[]>;

   /** arrays of bitsets indexed by component id tracking which entities had them removed this tick */
   components_removed!: t<ReactiveBitset[]>;

   /** global bitset tracking entities that were removed/deleted this tick */
   entities_removed!: t<ReactiveBitset>;

   /** bitset tracking added resources by their type id */
   resources_added!: t<ReactiveBitset>;

   /** bitset tracking mutated resources by their type id */
   resources_mutated!: t<ReactiveBitset>;

   /** bitset tracking removed resources by their type id */
   resources_removed!: t<ReactiveBitset>;
}