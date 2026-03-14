'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/backends/ecs-storage-backend-archetype/src/operations/reactivity.ts
 */

import type { ResourceArchetypeMap } from '@self/ecs/resources/archetype';

/**
 * builds a bitmask representing the set of archetypes that match the query filters
 */
export function query_build_filter_mask(
   r_archetypes: ResourceArchetypeMap,
   //
   matching_archetype_ids: Set<string>
): Uint32Array {
   let max_id = 0;

   for (let i = 0; i < r_archetypes.archetypes_by_internal_id.length; i++) {
      if (r_archetypes.archetypes_by_internal_id[i]) {
         max_id = i;
      }
   }

   const mask = new Uint32Array((max_id >>> 5) + 1);

   for (const str_id of matching_archetype_ids) {
      const archetype = r_archetypes.archetypes_by_id.get(str_id);

      if (archetype) {
         const id = archetype.internal_id;

         mask[id >>> 5]! |= (1 << (id & 31));
      }
   }

   return mask;
}