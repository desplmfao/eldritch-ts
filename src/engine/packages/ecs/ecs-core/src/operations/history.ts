'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/operations/history.ts
 */

import type { IWorld } from '@self/types/world';
import { entity_index, type EntityId, ENTITY_MAX_INDEX } from '@self/types/entity';
import type { Component, ComponentConstructor } from '@self/types/component';

import {
   ResourceHistoryPolicy,
   ResourceComponentHistory,
   ResourceGlobalVersion,
   ComponentHistoryStorage,
} from '@self/ecs/resources/history';
import type { ResourceWorldTick } from '@self/ecs/resources/core';

import { get_component_id } from '@self/registries';
import type { HistoryAccessor } from '@self/types/history';

export const INITIAL_HISTORY_STRIDE = 256;

export function history_create_accessor<C extends Component>(
   r_history: ResourceComponentHistory,
   r_world_tick: ResourceWorldTick,
   //
   component_ctor: ComponentConstructor<C>
): HistoryAccessor<C> | undefined {
   const comp_id = get_component_id(component_ctor as new () => Component);
   const storage = r_history.buffers[comp_id];

   if (!storage) {
      return;
   }

   if (r_history.accessors[comp_id]) {
      return r_history.accessors[comp_id] as HistoryAccessor<C>;
   }

   const {
      depth
   } = storage;

   const factory_code = `\
      return {
         get(entity_id, target_tick) {
            const current_tick = r_world_tick.data;
            const stride = storage.stride;
            
            const meta_tick = storage.meta_tick;
            const meta_entity = storage.meta_entity;
            const data = storage.data;
            const entity_to_slot = storage.entity_to_slot;

            const slot = entity_to_slot.get(entity_id & 0xFFFFF);

            if (slot === 0xFFFFFFFF) {
               return;
            }

            const effective_tick = target_tick > current_tick
               ? current_tick
               : target_tick;

            for (let i = 0; i < ${depth}; i++) {
               const t = effective_tick - i;
               
               if (t < 0) {
                  break;
               }

               const row_start = (t % ${depth}) * stride;
               const idx = row_start + slot;
               
               const recorded_tick = meta_tick.get(idx);

               if (recorded_tick === t) {
                  if (meta_entity.get(idx) === entity_id) {
                     return data.get(idx);
                  }
               }
               
               if (recorded_tick > t) {
                  return; 
               }
            }

            return;
         },

         each(entity_id, callback) {
            const current_tick = r_world_tick.data;
            const stride = storage.stride;
            
            const meta_tick = storage.meta_tick;
            const meta_entity = storage.meta_entity;
            const data = storage.data;
            const entity_to_slot = storage.entity_to_slot;

            const slot = entity_to_slot.get(entity_id & 0xFFFFF);

            if (slot === 0xFFFFFFFF) {
               return;
            }

            for (let i = 0; i < ${depth}; i++) {
               const t = current_tick - i;

               if (t < 0) {
                  break;
               }

               const row_start = (t % ${depth}) * stride;
               const idx = row_start + slot;

               if (
                  meta_tick.get(idx) === t
                  && meta_entity.get(idx) === entity_id
               ) {
                  callback(t, 0, data.get(idx));
               }
            }
         }
      };\
   `;

   const fn_accessor = new Function(
      'storage',
      'r_world_tick',
      factory_code
   );

   const accessor = fn_accessor(
      storage,
      //
      r_world_tick
   ) as HistoryAccessor<C>;

   r_history.accessors[comp_id] = accessor;

   return accessor;
}

export function history_configure_component(
   r_policy: ResourceHistoryPolicy,
   r_history: ResourceComponentHistory,
   //
   component_ctor: ComponentConstructor,
   depth: number
): void {
   const id = get_component_id(component_ctor);

   r_policy.component_policies[id] = depth;
   r_history.accessors[id] = undefined;

   if (depth > 0) {
      r_policy.active_component_ids.add(id);
   } else {
      r_policy.active_component_ids.delete(id);
   }
}

export function history_configure_entity(
   r_policy: ResourceHistoryPolicy,
   //
   entity_id: EntityId,
   component_ctor: ComponentConstructor,
   depth: number
): void {
   const comp_id = get_component_id(component_ctor);

   let overrides = r_policy.entity_overrides.get(entity_id);

   if (!overrides) {
      overrides = r_policy.entity_overrides.emplace(entity_id);
   }

   overrides[comp_id] = depth;
}

export function history_get_or_create_storage(
   r_history: ResourceComponentHistory,
   //
   comp_id: number,
   depth: number
): ComponentHistoryStorage {
   let storage = r_history.buffers[comp_id];

   if (
      !storage
      || storage.depth !== depth
   ) {
      storage = r_history.buffers.emplace(comp_id);

      storage.depth = depth;
      storage.stride = INITIAL_HISTORY_STRIDE;

      const capacity = depth * storage.stride;

      storage.data.length = capacity;

      storage.meta_tick.length = capacity;
      storage.meta_tick.fill(0xFFFFFFFF);

      storage.meta_entity.length = capacity;
      storage.meta_entity.fill(0xFFFFFFFF);

      storage.entity_to_slot.length = ENTITY_MAX_INDEX + 1;
      storage.entity_to_slot.fill(0xFFFFFFFF);

      storage.slot_to_entity.length = storage.stride;
      storage.slot_to_entity.fill(0);
   }

   return storage;
}

export function history_get_entity_slot(
   storage: ComponentHistoryStorage,
   //
   entity_id: EntityId
): number {
   const idx = entity_index(entity_id);

   let slot = storage.entity_to_slot[idx]!;

   if (slot === 0xFFFFFFFF) {
      if (
         storage.free_slots
         && storage.free_slots.length > 0
      ) {
         slot = storage.free_slots.pop()!;
      } else {
         if (storage.next_slot_id >= storage.stride) {
            history_resize_storage(storage, storage.stride * 2);
         }

         slot = storage.next_slot_id++;
      }

      storage.entity_to_slot[idx] = slot;
      storage.slot_to_entity[slot] = entity_id;
   }

   return slot;
}

/** 
 * resizes the storage arrays to a new stride capacity in-place
 */
function history_resize_storage(
   storage: ComponentHistoryStorage,
   //
   new_stride: number
): void {
   const old_stride = storage.stride;
   const depth = storage.depth;
   const new_capacity = depth * new_stride;

   storage.data.length = new_capacity;
   storage.meta_tick.length = new_capacity;
   storage.meta_entity.length = new_capacity;

   storage.slot_to_entity.length = new_stride;
   storage.slot_to_entity.fill(0xFFFFFFFF, old_stride);

   const arr = storage.data;
   const ticks = storage.meta_tick.bytes;
   const entities = storage.meta_entity.bytes;

   for (let r = depth - 1; r >= 0; r--) {
      const old_row_start = r * old_stride;
      const new_row_start = r * new_stride;

      for (let c = old_stride - 1; c >= 0; c--) {
         const src_idx = old_row_start + c;
         const dst_idx = new_row_start + c;

         if (src_idx === dst_idx) {
            continue;
         }

         const val = arr[src_idx];

         if (val) {
            arr[dst_idx] = val;
            arr[src_idx] = undefined;
         }

         ticks[dst_idx] = ticks[src_idx]!;
         ticks[src_idx] = 0xFFFFFFFF;

         entities[dst_idx] = entities[src_idx]!;
         entities[src_idx] = 0xFFFFFFFF;
      }

      const gap_start = new_row_start + old_stride;
      const gap_end = new_row_start + new_stride;

      if (gap_end > gap_start) {
         ticks.fill(0xFFFFFFFF, gap_start, gap_end);
         entities.fill(0xFFFFFFFF, gap_start, gap_end);
      }
   }

   storage.stride = new_stride;
}

export function history_capture(
   world: IWorld,
   //
   r_policy: ResourceHistoryPolicy,
   r_history: ResourceComponentHistory,
   r_global_version: ResourceGlobalVersion,
   //
   entity_id: EntityId,
   component: Component,
   current_tick: number
): void {
   let depth = 0;

   const comp_id = get_component_id(component.constructor as ComponentConstructor);
   const entity_override = r_policy.entity_overrides.get(entity_id);

   if (
      entity_override
      && entity_override.has(comp_id)
   ) {
      depth = entity_override[comp_id]!;
   } else {
      depth = r_policy.component_policies[comp_id] ?? 0;
   }

   if (depth <= 0) {
      return;
   }

   const storage = history_get_or_create_storage(r_history, comp_id, depth);
   const slot = history_get_entity_slot(storage, entity_id);

   const row_start = (current_tick % depth) * storage.stride;
   const index = row_start + slot;

   let target = storage.data[index];

   if (!target) {
      target = world.storage_backend.component_construct(component.constructor as ComponentConstructor);

      storage.data[index] = target;
   }

   target.z_$copy_from?.(component);

   storage.meta_entity[index] = entity_id;
   storage.meta_tick[index] = current_tick;

   r_global_version.current_gvid++;
}