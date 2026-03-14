'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/backends/ecs-storage-backend-archetype/src/operations/query/resolution.ts
 */

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import type { IViewOptions, QueryRequest } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import type { ComponentConstructor } from '@eldritch-engine/ecs-core/types/component';

import { reactivity_get_or_create_bitset } from '@eldritch-engine/ecs-core/operations/reactivity';

import { ResourceReactiveRegistry, ReactiveBitset } from '@eldritch-engine/ecs-core/ecs/resources/reactivity';
import type { ResourceEntityAllocator } from '@eldritch-engine/ecs-core/ecs/resources/entity_allocator';

import { get_component_id } from '@eldritch-engine/ecs-core/registries';

import type { ResourceArchetypeMap } from '@self/ecs/resources/archetype';
import type { ResourceEntityTimeline } from '@self/ecs/resources/entity_timeline';
import { ResourceQueryCache, query_cache_generate_key } from '@self/ecs/resources/query_cache';

import { archetype_find_matching } from '@self/operations/archetype';

import {
   type JITQueryFunction,
   QueryMode,
   QueryTarget,
   DisposableQueryContext,
   BufferPool
} from '@self/operations/query/types';
import { generate_query_function } from '@self/operations/query/codegen';

import { MAX_ENTITIES } from '@self/constants';

/** @internal */
export const FUNCTION_CACHE = new Map<string, JITQueryFunction>();

/** @internal */
export const SCRATCH_NORMALIZED_COMPONENTS: QueryRequest[] = [];

/** @internal */
export const SCRATCH_IDS_WITH: number[] = [];
/** @internal */
export const SCRATCH_IDS_WITHOUT: number[] = [];

/** @internal */
export const SCRATCH_IDS_ADDED: number[] = [];
/** @internal */
export const SCRATCH_IDS_MUTATED: number[] = [];
/** @internal */
export const SCRATCH_IDS_REMOVED: number[] = [];

/** @internal */
export const SCRATCH_IDS_WITH_OPTIONAL: number[] = [];
/** @internal */
export const SCRATCH_IDS_WITHOUT_OPTIONAL: number[] = [];

/** @internal */
export const SCRATCH_IDS_REQUIRED_BASE: number[] = [];
/** @internal */
export const SCRATCH_IDS_LOCAL_REQS: number[] = [];
/** @internal */
export const SCRATCH_IDS_ALL_REQUIRED: number[] = [];

/** @internal */
export const SCRATCH_SET_DEDUP = new Set<number>();
/** @internal */
export const SCRATCH_REACTIVE_BITSETS: ReactiveBitset[] = [];
/** @internal */
export const SCRATCH_COMPONENT_SIGS: string[] = [];

export function resolve_query_context(
   allocator: IAllocator,
   //
   r_archetypes: ResourceArchetypeMap,
   r_entity_timeline: ResourceEntityTimeline,
   r_query_cache: ResourceQueryCache,
   r_reactivity: ResourceReactiveRegistry,
   r_entity_allocator: ResourceEntityAllocator,
   //
   components: (ComponentConstructor | QueryRequest)[],
   options: IViewOptions
): DisposableQueryContext {
   SCRATCH_NORMALIZED_COMPONENTS.length = 0;
   const comp_len = components.length;

   for (let i = 0; i < comp_len; i++) {
      const c = components[i]!;

      if (
         'prototype' in c
         && c.prototype
      ) {
         SCRATCH_NORMALIZED_COMPONENTS.push({
            ctor: c as ComponentConstructor,
            relations: [],
            is_optional: false
         });
      } else {
         SCRATCH_NORMALIZED_COMPONENTS.push(c as QueryRequest);
      }
   }

   SCRATCH_REACTIVE_BITSETS.length = 0;

   SCRATCH_IDS_ADDED.length = 0;
   SCRATCH_IDS_MUTATED.length = 0;
   SCRATCH_IDS_REMOVED.length = 0;

   const added_list = options.added;

   if (added_list) {
      for (let i = 0; i < added_list.length; i++) {
         const id = get_component_id(added_list[i]!);

         if (id !== -1) {
            SCRATCH_IDS_ADDED.push(id);

            reactivity_get_or_create_bitset(r_reactivity, id, 'added', MAX_ENTITIES);
         }
      }
   }

   const mutated_list = options.mutated;

   if (mutated_list) {
      for (let i = 0; i < mutated_list.length; i++) {
         const id = get_component_id(mutated_list[i]!);

         if (id !== -1) {
            SCRATCH_IDS_MUTATED.push(id);

            reactivity_get_or_create_bitset(r_reactivity, id, 'mutated', MAX_ENTITIES);
         }
      }
   }

   const removed_list = options.removed;

   if (removed_list) {
      for (let i = 0; i < removed_list.length; i++) {
         const id = get_component_id(removed_list[i]!);

         if (id !== -1) {
            SCRATCH_IDS_REMOVED.push(id);

            reactivity_get_or_create_bitset(r_reactivity, id, 'removed', MAX_ENTITIES);
         }
      }
   }

   if (added_list) {
      for (let i = 0; i < SCRATCH_IDS_ADDED.length; i++) {
         const id = SCRATCH_IDS_ADDED[i]!;

         SCRATCH_REACTIVE_BITSETS.push(reactivity_get_or_create_bitset(r_reactivity, id, 'added', MAX_ENTITIES));
      }
   }

   if (mutated_list) {
      for (let i = 0; i < SCRATCH_IDS_MUTATED.length; i++) {
         const id = SCRATCH_IDS_MUTATED[i]!;

         SCRATCH_REACTIVE_BITSETS.push(reactivity_get_or_create_bitset(r_reactivity, id, 'mutated', MAX_ENTITIES));
      }
   }

   if (removed_list) {
      for (let i = 0; i < SCRATCH_IDS_REMOVED.length; i++) {
         const id = SCRATCH_IDS_REMOVED[i]!;

         SCRATCH_REACTIVE_BITSETS.push(reactivity_get_or_create_bitset(r_reactivity, id, 'removed', MAX_ENTITIES));
      }
   }

   const is_reactive = SCRATCH_REACTIVE_BITSETS.length > 0;
   const arch_list = r_archetypes.archetypes_by_internal_id;

   SCRATCH_IDS_LOCAL_REQS.length = 0;
   SCRATCH_IDS_REQUIRED_BASE.length = 0;

   for (let i = 0; i < SCRATCH_NORMALIZED_COMPONENTS.length; i++) {
      const c = SCRATCH_NORMALIZED_COMPONENTS[i]!;

      const id = c.relations.length > 0
         ? get_component_id(c.relations[0]!)
         : get_component_id(c.ctor);

      SCRATCH_IDS_LOCAL_REQS.push(id);

      if (!c.is_optional) {
         SCRATCH_IDS_REQUIRED_BASE.push(id);
      }
   }

   SCRATCH_IDS_WITH.length = 0;
   const with_list = options.with;

   if (with_list) {
      for (let i = 0; i < with_list.length; i++) {
         SCRATCH_IDS_WITH.push(get_component_id(with_list[i]!));
      }
   }

   SCRATCH_SET_DEDUP.clear();

   for (let i = 0; i < SCRATCH_IDS_REQUIRED_BASE.length; i++) {
      SCRATCH_SET_DEDUP.add(SCRATCH_IDS_REQUIRED_BASE[i]!);
   }

   for (let i = 0; i < SCRATCH_IDS_WITH.length; i++) {
      SCRATCH_SET_DEDUP.add(SCRATCH_IDS_WITH[i]!);
   }

   SCRATCH_IDS_ALL_REQUIRED.length = 0;

   for (const id of SCRATCH_SET_DEDUP) {
      SCRATCH_IDS_ALL_REQUIRED.push(id);
   }

   SCRATCH_IDS_ADDED.sort((a, b) => a - b);
   const added_sig = SCRATCH_IDS_ADDED.join(',');

   SCRATCH_IDS_MUTATED.sort((a, b) => a - b);
   const mutated_sig = SCRATCH_IDS_MUTATED.join(',');

   SCRATCH_IDS_REMOVED.sort((a, b) => a - b);
   const removed_sig = SCRATCH_IDS_REMOVED.join(',');

   SCRATCH_COMPONENT_SIGS.length = 0;

   for (let i = 0; i < SCRATCH_NORMALIZED_COMPONENTS.length; i++) {
      const c = SCRATCH_NORMALIZED_COMPONENTS[i]!;

      let rel_sig = '';

      if (c.relations.length > 0) {
         const rel_ids = c.relations.map(r => get_component_id(r));

         rel_sig = is_reactive ? `>${rel_ids.join('>')}` : `R${rel_ids.join('.')}`;
      }

      const opt_sig = (
         !is_reactive
         && c.is_optional
      )
         ? 'O'
         : '';

      SCRATCH_COMPONENT_SIGS.push(`${get_component_id(c.ctor)}${rel_sig}${opt_sig}`);
   }

   let comp_key_part = '';

   if (is_reactive) {
      SCRATCH_COMPONENT_SIGS.sort();

      comp_key_part = SCRATCH_COMPONENT_SIGS.join(',');
   } else {
      comp_key_part = SCRATCH_COMPONENT_SIGS.join(',');
   }

   SCRATCH_IDS_ALL_REQUIRED.sort((a, b) => a - b);

   SCRATCH_IDS_WITHOUT.length = 0;
   const without_list = options.without;

   if (without_list) {
      for (let i = 0; i < without_list.length; i++) {
         SCRATCH_IDS_WITHOUT.push(get_component_id(without_list[i]!));
      }
   }

   const with_or_groups = options.with_or
      ?.map(group => group.map(get_component_id)) ?? [];

   const without_or_groups = options.without_or
      ?.map(group => group.map(get_component_id)) ?? [];

   SCRATCH_IDS_WITH_OPTIONAL.length = 0;
   const with_opt = options.with_optional;

   if (with_opt) {
      for (let i = 0; i < with_opt.length; i++) {
         SCRATCH_IDS_WITH_OPTIONAL.push(get_component_id(with_opt[i]!));
      }
   }

   SCRATCH_IDS_WITHOUT_OPTIONAL.length = 0;
   const without_opt = options.without_optional;
   if (without_opt) {
      for (let i = 0; i < without_opt.length; i++) {
         SCRATCH_IDS_WITHOUT_OPTIONAL.push(get_component_id(without_opt[i]!));
      }
   }

   let mask_key = '';

   if (is_reactive) {
      const reactive_sig = `a:${added_sig}|m:${mutated_sig}|r:${removed_sig}`;

      mask_key = `reactive:${comp_key_part}:${SCRATCH_IDS_ALL_REQUIRED.join(',')}|${reactive_sig}`;
   } else {
      mask_key = comp_key_part
         + '|'
         + query_cache_generate_key(
            [],
            {
               with: SCRATCH_IDS_ALL_REQUIRED,
               with_or: with_or_groups,
               with_optional: SCRATCH_IDS_WITH_OPTIONAL,
               without: SCRATCH_IDS_WITHOUT,
               without_or: without_or_groups,
               without_optional: SCRATCH_IDS_WITHOUT_OPTIONAL,
            }
         );
   }

   let cached_entry = r_query_cache.cache.get(mask_key);

   if (
      cached_entry
      && cached_entry.structure_generation === r_archetypes.structure_generation
   ) {
      return new DisposableQueryContext(
         cached_entry.execution_args,
         is_reactive,
         mask_key,
         cached_entry.is_empty
      );
   }

   const matching_ids = archetype_find_matching(
      r_archetypes,
      SCRATCH_IDS_ALL_REQUIRED,
      {
         without: SCRATCH_IDS_WITHOUT,
         with_or: with_or_groups,
         without_or: without_or_groups
      }
   );

   const is_empty = matching_ids.size === 0
      && SCRATCH_IDS_ALL_REQUIRED.length > 0;

   const ctors = SCRATCH_NORMALIZED_COMPONENTS.map(c => c.ctor);
   const bitsets = new Array(ctors.length);

   for (let i = 0; i < ctors.length; i++) {
      const id = get_component_id(ctors[i]!);

      // TODO: unhardcode mutated?
      bitsets[i] = reactivity_get_or_create_bitset(r_reactivity, id, 'mutated', MAX_ENTITIES);
   }

   let execution_args: any[];

   if (is_reactive) {
      const summaries = new Array(SCRATCH_REACTIVE_BITSETS.length);
      const leafs = new Array(SCRATCH_REACTIVE_BITSETS.length);

      for (let i = 0; i < SCRATCH_REACTIVE_BITSETS.length; i++) {
         summaries[i] = SCRATCH_REACTIVE_BITSETS[i]!.summary;
         leafs[i] = SCRATCH_REACTIVE_BITSETS[i]!.leafs;
      }

      const allowed_archetype_mask = BufferPool.rent_u8(r_archetypes.next_archetype_internal_id);
      allowed_archetype_mask.fill(0);

      for (const id of matching_ids) {
         const arch = r_archetypes.archetypes_by_id.get(id);

         if (arch) {
            allowed_archetype_mask[arch.internal_id] = 1;
         }
      }

      execution_args = [
         summaries,
         leafs,
         //
         r_entity_timeline.head_records,
         r_entity_timeline.records_archetype_id,
         r_entity_timeline.records_page_index,
         r_entity_timeline.records_row_index,
         r_entity_timeline.records_tick_end,
         //
         arch_list,
         allowed_archetype_mask,
         //
         r_reactivity.entities_removed.leafs,
         r_entity_allocator.generations,
         r_archetypes.zombie_bitset_leafs,
         //
         allocator,
         ctors,
         bitsets
      ];

   } else {
      const archetypes_array = [];

      if (!is_empty) {
         for (const id of matching_ids) {

            const arch = r_archetypes.archetypes_by_id.get(id);
            if (arch) {
               archetypes_array.push(arch);
            }
         }
      }

      execution_args = [
         archetypes_array,
         r_reactivity.entities_removed.leafs,
         //
         r_entity_timeline.head_records,
         r_entity_timeline.records_archetype_id,
         r_entity_timeline.records_page_index,
         r_entity_timeline.records_row_index,
         r_entity_timeline.records_tick_end,
         //
         arch_list,
         r_entity_allocator.generations,
         //
         allocator,
         ctors,
         bitsets
      ];
   }

   r_query_cache.cache.set(
      mask_key,
      {
         result: [...matching_ids],
         structure_generation: r_archetypes.structure_generation,
         execution_args,
         is_empty
      }
   );

   return new DisposableQueryContext(execution_args, is_reactive, mask_key, is_empty);
}

export function get_or_compile_query_function(
   cache_key: string,
   components: (ComponentConstructor | QueryRequest)[],
   is_reactive: boolean,
   mode: QueryMode,
   target: QueryTarget,
   is_async: boolean
): JITQueryFunction {
   const normalized = new Array(components.length);

   for (let i = 0; i < components.length; i++) {
      const c = components[i]!;

      if ('prototype' in c) {
         normalized[i] = {
            ctor: c,
            relations: [],
            is_optional: false
         };
      } else {
         normalized[i] = c;
      }
   }

   const comp_sigs = new Array(normalized.length);

   for (let i = 0; i < normalized.length; i++) {
      const c = normalized[i]!;

      const id = get_component_id(c.ctor);

      let rel_sig = '';

      if (c.relations.length > 0) {
         const rel_ids = new Array(c.relations.length);

         for (let j = 0; j < c.relations.length; j++) {
            rel_ids[j] = get_component_id(c.relations[j]!);
         }

         rel_sig = rel_ids.join(',');
      }

      comp_sigs[i] = `${id}:${rel_sig}`;
   }

   const comp_sig = comp_sigs.join(',');

   const op_key = `${cache_key}|${comp_sig}|${mode}|${target}|${is_async}`;

   if (FUNCTION_CACHE.has(op_key)) {
      return FUNCTION_CACHE.get(op_key)!;
   }

   const fn = generate_query_function(normalized, is_reactive, mode, target, is_async);

   FUNCTION_CACHE.set(op_key, fn);

   return fn;
}