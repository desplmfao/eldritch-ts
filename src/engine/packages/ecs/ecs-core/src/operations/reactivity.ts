'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/operations/reactivity.ts
 */

import type { IGuerreroArray } from '@eldritch-engine/type-utils/guerrero/interfaces';

import { MOCK_BITSET, ReactiveBitset, ResourceReactiveRegistry } from '@self/ecs/resources/reactivity';

/** 
 * resolves or initializes a reactive bitset for a specific component and change type 
 */
export function reactivity_get_or_create_bitset(
   r_registry: ResourceReactiveRegistry,
   //
   component_id: number,
   mode: 'added' | 'mutated' | 'removed',
   world_capacity: number
): ReactiveBitset {
   if (component_id === -1) {
      return MOCK_BITSET;
   }

   let target_array: IGuerreroArray<ReactiveBitset>;

   if (mode === 'added') {
      target_array = r_registry.components_added;
   } else if (mode === 'mutated') {
      target_array = r_registry.components_mutated;
   } else {
      target_array = r_registry.components_removed;
   }

   let bitset = target_array.get(component_id);

   if (
      !bitset
      || bitset.leafs.length === 0
   ) {
      const leaf_count = (world_capacity >>> 5) + 1;
      const sum_count = (leaf_count >>> 5) + 1;

      // TODO: figure out why this is required
      if (!bitset) {
         bitset = target_array.emplace(component_id);
      }

      bitset.leafs.length = leaf_count;
      bitset.leafs.clear();
      bitset.summary.length = sum_count;
      bitset.summary.clear();
   }

   return bitset;
}