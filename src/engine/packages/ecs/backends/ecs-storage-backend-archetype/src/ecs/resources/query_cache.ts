'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/backends/ecs-storage-backend-archetype/src/ecs/resources/query_cache.ts
 */

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { Resource } from '@eldritch-engine/ecs-core/types/resource';

/**
 * generates a deterministic string key for a query based on its components and filters
 *
 * @param components - the list of primary component ids
 * @param options - the filtered component ids
 */
export function query_cache_generate_key(
   components: number[],
   options?: {
      with?: number[];
      with_or?: number[][];
      with_optional?: number[];
      without?: number[];
      without_or?: number[][];
      without_optional?: number[];
   }
): string {
   const sort_flat = (arr?: number[]) => (arr ?? []).slice().sort((a, b) => a - b).join(',');

   const sort_groups = (groups?: number[][]) => (groups ?? [])
      .map(g => g.slice().sort((a, b) => a - b).join(','))
      .sort()
      .join(';');

   return [
      sort_flat(components),
      sort_flat(options?.with),
      sort_groups(options?.with_or),
      sort_flat(options?.with_optional),
      sort_flat(options?.without),
      sort_groups(options?.without_or),
      sort_flat(options?.without_optional)
   ].join('|');
}

export interface CachedQueryEntry {
   /** the raw result of archetype ids matching the query */
   result: string[];

   /** the archetype structure generation this result was built against */
   structure_generation: number;

   /** 
    * the prepared argument array for the jit function 
    *
    * cached to avoid allocation on every frame 
    */
   execution_args: any[];

   /**
    * true if no archetypes matched this query
    *
    * allows skipping execution entirely
    */
   is_empty: boolean;
}

@Reflectable()
export class ResourceQueryCache extends Resource {
   cache: Map<string, CachedQueryEntry> = new Map();

   clear(): void {
      this.cache.clear();
   }

   override free(): void {
      this.clear();
   }
}