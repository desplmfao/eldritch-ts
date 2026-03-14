'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/ecs/systems/history_capture.ts
 */

import type { IWorld } from '@self/types/world';
import { System } from '@self/types/system';
import type { Res } from '@self/types/markers';
import type { Component } from '@self/types/component';
import { entity_id_create, entity_index } from '@self/types/entity';

import { ResourceHistoryPolicy, ResourceComponentHistory, ResourceGlobalVersion, } from '@self/ecs/resources/history';
import { ResourceReactiveRegistry, type ReactiveBitset } from '@self/ecs/resources/reactivity';
import { ResourceWorldTick } from '@self/ecs/resources/core';
import { ResourceEntityAllocator } from '@self/ecs/resources/entity_allocator';

import { history_capture, history_get_entity_slot, history_get_or_create_storage } from '@self/operations/history';

import { get_component_ctor } from '@self/registries';

export class SystemHistoryCapture extends System {
   override order = 900_000_000_000;

   async update(
      world: IWorld,
      //
      r_component_history_policy: Res<ResourceHistoryPolicy>,
      r_component_history: Res<ResourceComponentHistory>,
      r_global_version: Res<ResourceGlobalVersion>,
      r_reactivity: Res<ResourceReactiveRegistry>,
      r_world_tick: Res<ResourceWorldTick>,
      r_entity_allocator: Res<ResourceEntityAllocator>
   ) {
      const current_tick = r_world_tick.data;

      for (const comp_id of r_component_history_policy.active_component_ids) {
         const depth = r_component_history_policy.component_policies[comp_id] ?? 0;

         if (depth <= 0) {
            continue;
         }

         history_get_or_create_storage(r_component_history, comp_id, depth);

         this.z_$process_bitset(world, r_component_history_policy, r_component_history, r_global_version, current_tick, r_entity_allocator, comp_id, r_reactivity.components_added[comp_id]);
         this.z_$process_bitset(world, r_component_history_policy, r_component_history, r_global_version, current_tick, r_entity_allocator, comp_id, r_reactivity.components_mutated[comp_id]);

         this.z_$process_removal_bitset(r_component_history, comp_id, current_tick, r_reactivity.components_removed[comp_id]);
      }

      for (const [entity_id, overrides] of r_component_history_policy.entity_overrides.entries()) {
         for (const [comp_id, depth] of overrides.entries()) {
            if (
               depth <= 0
               || r_component_history_policy.active_component_ids.has(comp_id)
            ) {
               continue;
            }

            const bitset_mutated = r_reactivity.components_mutated[comp_id];
            const bitset_added = r_reactivity.components_added[comp_id];
            const bitset_removed = r_reactivity.components_removed[comp_id];

            const idx = entity_index(entity_id);

            if (
               (bitset_mutated && bitset_mutated.get(idx))
               || (bitset_added && bitset_added.get(idx))
            ) {
               const ctor = get_component_ctor(comp_id);

               if (ctor) {
                  const comp = world.component_get(entity_id, ctor);

                  if (comp) {
                     history_capture(world, r_component_history_policy, r_component_history, r_global_version, entity_id, comp, current_tick);
                  }
               }
            } else if (
               bitset_removed
               && bitset_removed.get(idx)
            ) {
               const storage = r_component_history.buffers[comp_id];

               if (storage) {
                  const row_start = (current_tick % storage.depth) * storage.stride;
                  const slot = history_get_entity_slot(storage, entity_id);

                  storage.data[row_start + slot] = undefined as any;
                  storage.meta_tick[row_start + slot] = current_tick;
                  storage.meta_entity[row_start + slot] = entity_id;
               }
            }
         }
      }
   }

   z_$process_bitset(
      world: IWorld,
      //
      r_component_history_policy: ResourceHistoryPolicy,
      r_component_history: ResourceComponentHistory,
      r_global_version: ResourceGlobalVersion,
      target_tick: number,
      r_entity_allocator: ResourceEntityAllocator,
      //
      comp_id: number,
      bitset: ReactiveBitset | undefined
   ) {
      if (!bitset) {
         return;
      }

      const summary = bitset.summary;
      const leafs = bitset.leafs;

      for (let i = 0; i < summary.length; i++) {
         const sum = summary[i]!;

         if (sum === 0) {
            continue;
         }

         for (let j = 0; j < 32; j++) {
            if ((sum & (1 << j)) === 0) {
               continue;
            }

            const leaf_idx = (i * 32) | j;
            const leaf = leafs[leaf_idx]!;

            for (let k = 0; k < 32; k++) {
               if ((leaf & (1 << k)) !== 0) {
                  const ent_idx = (leaf_idx * 32) | k;
                  const gen = r_entity_allocator.generations[ent_idx]!;

                  const entity_id = entity_id_create(ent_idx, gen);
                  const ctor = get_component_ctor(comp_id);

                  if (ctor) {
                     // TODO: not use component get, its slow
                     const comp = world.component_get(entity_id, ctor);

                     if (comp) {
                        history_capture(world, r_component_history_policy, r_component_history, r_global_version, entity_id, comp, target_tick);
                     }
                  }
               }
            }
         }
      }
   }

   z_$process_removal_bitset(
      r_component_history: ResourceComponentHistory,
      //
      comp_id: number,
      target_tick: number,
      bitset: ReactiveBitset | undefined
   ) {
      if (!bitset) {
         return;
      }

      const storage = r_component_history.buffers[comp_id];

      if (!storage) {
         return;
      }

      const summary = bitset.summary;
      const leafs = bitset.leafs;
      const row_start = (target_tick % storage.depth) * storage.stride;

      for (let i = 0; i < summary.length; i++) {
         const sum = summary[i]!;

         if (sum === 0) {
            continue;
         }

         for (let j = 0; j < 32; j++) {
            if ((sum & (1 << j)) === 0) {
               continue;
            }

            const leaf_idx = (i * 32) | j;
            const leaf = leafs[leaf_idx]!;

            for (let k = 0; k < 32; k++) {
               if ((leaf & (1 << k)) !== 0) {
                  const ent_idx = (leaf_idx * 32) | k;
                  const slot = storage.entity_to_slot[ent_idx]!;

                  if (slot !== 0xFFFFFFFF) {
                     storage.data[row_start + slot] = undefined as unknown as Component;
                     storage.meta_tick[row_start + slot] = target_tick;
                  }
               }
            }
         }
      }
   }
}