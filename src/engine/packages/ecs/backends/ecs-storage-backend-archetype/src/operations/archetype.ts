'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/backends/ecs-storage-backend-archetype/src/operations/archetype.ts
 */

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { Component } from '@eldritch-engine/ecs-core/types/component';
import { type EntityId, entity_index } from '@eldritch-engine/ecs-core/types/entity';

import { get_component_ctor } from '@eldritch-engine/ecs-core/registries';

import { Archetype, ArchetypePage, ResourceArchetypeMap } from '@self/ecs/resources/archetype';
import { TICK_MAX, type ResourceEntityTimeline } from '@self/ecs/resources/entity_timeline';

import { FINGERPRINT_SIZE, PAGE_CAPACITY } from '@self/constants';

/** @internal */
export const SCRATCH_TARGET_IDS = new Set<number>();

/** @internal */
export const SCRATCH_MOVE_REMOVED = new Map<number, Component>();

/** @internal */
export const SCRATCH_NESTED_REMOVAL = new Map<number, Component>();

/** @internal */
export const SCRATCH_WALK_LIST: number[] = [];

/** @internal */
export const SCRATCH_SORT_BUFFER: number[] = [];

/** @internal */
export const SCRATCH_FINGERPRINT = new Uint32Array(FINGERPRINT_SIZE);

/** @internal */
export const SCRATCH_MATCHING_INTERNAL_IDS = new Set<number>();

/** @internal */
export const SCRATCH_INTERSECTION_TEMP = new Set<number>();

/** @internal */
export const SCRATCH_FINAL_MATCHING_SET = new Set<string>();

export function archetype_calculate_id(
   ids: Set<number> | ReadonlySet<number>
): string {
   if (ids.size === 0) {
      return '|empty|';
   }

   SCRATCH_SORT_BUFFER.length = 0;

   for (const id of ids) {
      SCRATCH_SORT_BUFFER.push(id);
   }

   SCRATCH_SORT_BUFFER.sort((a, b) => a - b);

   return SCRATCH_SORT_BUFFER.join('|');
}

export function archetype_calculate_id_from_sorted(
   sorted_ids: number[]
): string {
   if (sorted_ids.length === 0) {
      return '|empty|';
   }

   return sorted_ids.join('|');
}

export function archetype_calculate_fingerprint(
   ids: number[],
   out: Uint32Array
): void {
   out.fill(0);

   for (const id of ids) {
      const bucket = (id >>> 5) % FINGERPRINT_SIZE;
      const bit = id & 31;

      out[bucket]! |= (1 << bit);
   }
}

export function archetype_find_or_create(
   allocator: IAllocator,
   //
   r_archetype_map: ResourceArchetypeMap,
   //
   ids: Set<number> | ReadonlySet<number>
): Archetype {
   SCRATCH_SORT_BUFFER.length = 0;

   for (const id of ids) {
      SCRATCH_SORT_BUFFER.push(id);
   }

   SCRATCH_SORT_BUFFER.sort((a, b) => a - b);

   const sorted = [...SCRATCH_SORT_BUFFER];

   return archetype_find_or_create_from_sorted(
      allocator,
      //
      r_archetype_map,
      //
      sorted
   );
}

export function archetype_find_or_create_from_sorted(
   allocator: IAllocator,
   //
   r_archetype_map: ResourceArchetypeMap,
   //
   sorted_ids: number[]
): Archetype {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   const archetype_id = archetype_calculate_id_from_sorted(sorted_ids);

   let target_archetype = r_archetype_map.archetypes_by_id.get(archetype_id);

   if (!target_archetype) {
      target_archetype = allocator.create(Archetype);
      r_archetype_map.archetypes_by_id.set(archetype_id, target_archetype);

      target_archetype.id = archetype_id;
      target_archetype.internal_id = r_archetype_map.next_archetype_internal_id++;
      target_archetype.fingerprint.length = FINGERPRINT_SIZE;

      archetype_calculate_fingerprint(sorted_ids, target_archetype.fingerprint.bytes);

      for (const id of sorted_ids) {
         target_archetype.component_ids.push(id);

         const ctor = get_component_ctor(id);

         if (!ctor) {
            throw new Error(`unknown component id ${id}`);
         }

         // @ts-expect-error
         target_archetype.component_sizes.push(ctor.z_$schema.total_size);
         // @ts-expect-error
         target_archetype.component_alignments.push(ctor.z_$schema.alignment);
      }

      r_archetype_map.archetypes_by_internal_id[target_archetype.internal_id] = target_archetype;

      r_archetype_map.add_transitions.emplace(target_archetype.internal_id);
      r_archetype_map.remove_transitions.emplace(target_archetype.internal_id);
      r_archetype_map.back_transitions_add.emplace(target_archetype.internal_id);
      r_archetype_map.back_transitions_remove.emplace(target_archetype.internal_id);

      r_archetype_map.structure_generation++;

      logger.trace(`created new paged archetype ${archetype_id} (internal: ${target_archetype.internal_id}) for components: [${sorted_ids.join(', ') || 'none'}]`);

      for (const id of sorted_ids) {
         r_archetype_map.archetypes_by_component_id.emplace(id).push(target_archetype.internal_id);

         target_archetype.last_write_tick[id] = 0;
      }

      archetype_update_graph(
         r_archetype_map,
         target_archetype
      );
   }

   return target_archetype;
}

export function archetype_update_graph(
   r_archetype_map: ResourceArchetypeMap,
   //
   new_archetype: Archetype
): void {
   const new_internal_id = new_archetype.internal_id;
   const new_ids = new_archetype.component_ids;
   const new_len = new_ids.length;

   for (const existing_archetype of r_archetype_map.archetypes_by_id.values()) {
      if (!existing_archetype) {
         continue;
      }

      const existing_internal_id = existing_archetype.internal_id;
      const existing_ids = existing_archetype.component_ids;
      const existing_len = existing_ids.length;

      if (Math.abs(new_len - existing_len) !== 1) {
         continue;
      }

      if (new_len > existing_len) {
         let diff_id = -1;
         let mismatches = 0;

         let i_new = 0;
         let i_old = 0;

         while (
            i_new < new_len
            && i_old < existing_len
         ) {
            const val_new = new_ids[i_new]!;
            const val_old = existing_ids[i_old]!;

            if (val_new === val_old) {
               i_new++;
               i_old++;
            } else if (val_new < val_old) {
               diff_id = val_new;

               mismatches++;
               i_new++;
            } else {
               mismatches = 999;

               break;
            }

            if (mismatches > 1) {
               break;
            }
         }

         if (
            mismatches === 0
            && i_new < new_len
         ) {
            diff_id = new_ids[i_new]!;
            mismatches = 1;
         }

         if (mismatches === 1) {
            r_archetype_map.add_transitions[existing_internal_id]!.set(diff_id, new_internal_id);
            r_archetype_map.back_transitions_add[new_internal_id]!.set(existing_internal_id, diff_id);

            r_archetype_map.remove_transitions[new_internal_id]!.set(diff_id, existing_internal_id);
            r_archetype_map.back_transitions_remove[existing_internal_id]!.set(new_internal_id, diff_id);
         }

      } else {
         let diff_id = -1;
         let mismatches = 0;

         let i_new = 0;
         let i_old = 0;

         while (
            i_new < new_len
            && i_old < existing_len
         ) {
            const val_new = new_ids[i_new]!;
            const val_old = existing_ids[i_old]!;

            if (val_new === val_old) {
               i_new++;
               i_old++;
            } else if (val_old < val_new) {
               diff_id = val_old;

               mismatches++;
               i_old++;
            } else {
               mismatches = 999;

               break;
            }

            if (mismatches > 1) {
               break;
            }
         }

         if (
            mismatches === 0
            && i_old < existing_len
         ) {
            diff_id = existing_ids[i_old]!;
            mismatches = 1;
         }

         if (mismatches === 1) {
            r_archetype_map.add_transitions[new_internal_id]!.set(diff_id, existing_internal_id);
            r_archetype_map.back_transitions_add[existing_internal_id]!.set(new_internal_id, diff_id);

            r_archetype_map.remove_transitions[existing_internal_id]!.set(diff_id, new_internal_id);
            r_archetype_map.back_transitions_remove[new_internal_id]!.set(existing_internal_id, diff_id);
         }
      }
   }
}

export function archetype_allocate_page(
   allocator: IAllocator,
   //
   archetype: Archetype
): ArchetypePage {
   const page = allocator.create(ArchetypePage);
   page.entities.length = PAGE_CAPACITY;

   const comp_count = archetype.component_ids.length;
   let total_data_size = 0;

   for (let i = 0; i < comp_count; i++) {
      const align = archetype.component_alignments[i]!;
      const size = archetype.component_sizes[i]!;

      total_data_size = (total_data_size + (align - 1)) & ~(align - 1);
      page.data_pointers.push(total_data_size);

      total_data_size += size * PAGE_CAPACITY;
   }

   if (total_data_size > 0) {
      const buffer_ptr = allocator.allocate(total_data_size);
      page.data_buffer_ptr = buffer_ptr;

      for (let i = 0; i < comp_count; i++) {
         page.data_pointers[i] = buffer_ptr + page.data_pointers[i]!;
      }
   } else {
      page.data_buffer_ptr = 0;
   }

   archetype.pages.push(page);

   return page;
}

export function archetype_remove_entity_from(
   allocator: IAllocator,
   //
   r_archetype_map: ResourceArchetypeMap,
   r_entity_timeline: ResourceEntityTimeline,
   //
   entity_id: EntityId,
   out_removed_components?: Map<number, Component>,
   current_tick: number = TICK_MAX
): boolean {
   const entity_idx = entity_index(entity_id);
   const loc = r_entity_timeline.get_current_location(entity_idx);

   if (!loc) {
      return false;
   }

   const archetype = r_archetype_map.archetypes_by_internal_id[loc.archetype_id];

   if (!archetype) {
      return false;
   }

   const target_page = archetype.pages[loc.page_index]!;
   const row = loc.row;

   for (let i = 0; i < archetype.component_ids.length; i++) {
      const comp_id = archetype.component_ids[i]!;
      const size = archetype.component_sizes[i]!;
      const ptr = target_page.data_pointers[i]! + (row * size);

      const ctor = get_component_ctor(comp_id)!;

      const transient_view = new ctor(allocator.buffer, ptr, allocator);

      if (out_removed_components) {
         const standalone = allocator.create(ctor);

         standalone.z_$copy_from(transient_view);

         out_removed_components.set(comp_id, standalone);
      }

      transient_view.free?.();
   }

   const last_page_idx = archetype.pages.length - 1;
   const last_page = archetype.pages[last_page_idx]!;
   const last_row = last_page.count - 1;

   if (
      loc.page_index !== last_page_idx
      || row !== last_row
   ) {
      const last_entity_id = last_page.entities[last_row]!;

      target_page.entities[row] = last_entity_id;

      for (let i = 0; i < archetype.component_ids.length; i++) {
         const size = archetype.component_sizes[i]!;

         if (size > 0) {
            const dst_ptr = target_page.data_pointers[i]! + (row * size);
            const src_ptr = last_page.data_pointers[i]! + (last_row * size);

            const src_bytes = new Uint8Array(allocator.buffer, src_ptr, size);
            const dst_bytes = new Uint8Array(allocator.buffer, dst_ptr, size);

            dst_bytes.set(src_bytes);
         }
      }

      r_entity_timeline.update_location(last_entity_id, loc.page_index, row);
   }

   last_page.entities[last_row] = 0;

   for (let i = 0; i < archetype.component_ids.length; i++) {
      const size = archetype.component_sizes[i]!;

      if (size > 0) {
         const ptr = last_page.data_pointers[i]! + (last_row * size);

         new Uint8Array(allocator.buffer, ptr, size).fill(0);
      }
   }

   last_page.count--;

   if (
      last_page.count === 0
      && archetype.pages.length > 1
   ) {
      if (last_page.data_buffer_ptr !== 0) {
         allocator.free(last_page.data_buffer_ptr);
      }

      last_page.free();
      allocator.destroy(last_page);

      archetype.pages.pop();
   }

   r_entity_timeline.close_record(entity_idx, current_tick);

   return true;
}

export function archetype_add_entity_to(
   allocator: IAllocator,
   //
   r_archetype_map: ResourceArchetypeMap,
   r_entity_timeline: ResourceEntityTimeline,
   //
   entity_id: EntityId,
   archetype_id: string,
   component_map: Map<number, Component>,
   current_tick: number = 0
): {
   page_index: number,
   row: number;
} {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   const archetype = r_archetype_map.archetypes_by_id.get(archetype_id);

   if (!archetype) {
      const message = `attempted add to non-existent archetype ${archetype_id}`;

      logger.critical(message);
      throw new Error(message);
   }

   let target_page: ArchetypePage | undefined;
   let page_index = -1;

   for (let i = 0; i < archetype.pages.length; i++) {
      if (archetype.pages[i]!.count < PAGE_CAPACITY) {
         target_page = archetype.pages[i];
         page_index = i;

         break;
      }
   }

   if (!target_page) {
      target_page = archetype_allocate_page(allocator, archetype);
      page_index = archetype.pages.length - 1;
   }

   const row = target_page.count;
   target_page.entities[row] = entity_id;

   for (let i = 0; i < archetype.component_ids.length; i++) {
      const comp_id = archetype.component_ids[i]!;
      const size = archetype.component_sizes[i]!;
      const ptr = target_page.data_pointers[i]! + (row * size);

      const ctor = get_component_ctor(comp_id)!;

      const view = new ctor(allocator.buffer, ptr, allocator);
      const source_comp = component_map.get(comp_id);

      if (!source_comp) {
         const message = `entity '${entity_id}': missing component id '${comp_id}' for archetype '${archetype_id}'`;

         logger.critical(message);
         throw new Error(message);
      }

      view.z_$copy_from(source_comp);
   }

   target_page.count++;

   r_entity_timeline.add_record(entity_index(entity_id), archetype.internal_id, page_index, row, current_tick);

   return {
      page_index,
      row
   };
}

export function archetype_move_entity_to(
   allocator: IAllocator,
   //
   r_archetype_map: ResourceArchetypeMap,
   r_entity_timeline: ResourceEntityTimeline,
   //
   entity_id: EntityId,
   new_archetype_id: string,
   final_component_map: Map<number, Component>,
   current_tick: number = 0
): {
   page_index: number,
   row: number;
} {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   const entity_idx = entity_index(entity_id);
   const old_loc = r_entity_timeline.get_current_location(entity_idx);

   let old_archetype_id: string | undefined;

   if (old_loc) {
      const old_arch = r_archetype_map.archetypes_by_internal_id[old_loc.archetype_id]!;

      old_archetype_id = old_arch.id;

      if (old_archetype_id === new_archetype_id) {
         return {
            page_index: old_loc.page_index,
            row: old_loc.row
         };
      }

      archetype_remove_entity_from(
         allocator,
         //
         r_archetype_map,
         r_entity_timeline,
         //
         entity_id,
         undefined,
         current_tick
      );
   }

   logger.trace(`moving entity '${entity_id}' from ${old_archetype_id ?? 'none'} to ${new_archetype_id}`);

   return archetype_add_entity_to(
      allocator,
      //
      r_archetype_map,
      r_entity_timeline,
      //
      entity_id,
      new_archetype_id,
      final_component_map,
      current_tick
   );
}

export function archetype_find_matching(
   r_archetype_map: ResourceArchetypeMap,
   //
   required_component_ids: number[],
   options: {
      without?: number[];
      with_or?: number[][];
      without_or?: number[][];
   } = {}
): Set<string> {
   const with_list = required_component_ids;
   const without_list = options.without ?? [];
   const with_or_groups = options.with_or ?? [];
   const without_or_groups = options.without_or ?? [];

   archetype_calculate_fingerprint(with_list, SCRATCH_FINGERPRINT);

   SCRATCH_MATCHING_INTERNAL_IDS.clear();

   let initialized = false;

   for (const id of with_list) {
      const archetypes_with_component = r_archetype_map.archetypes_by_component_id[id];

      if (
         !archetypes_with_component
         || archetypes_with_component.length === 0
      ) {
         SCRATCH_MATCHING_INTERNAL_IDS.clear();
         SCRATCH_FINAL_MATCHING_SET.clear();

         return SCRATCH_FINAL_MATCHING_SET;
      }

      if (!initialized) {
         for (const arch_id of archetypes_with_component) {
            SCRATCH_MATCHING_INTERNAL_IDS.add(arch_id);
         }

         initialized = true;
      } else {
         SCRATCH_INTERSECTION_TEMP.clear();

         for (const arch_id of archetypes_with_component) {
            if (SCRATCH_MATCHING_INTERNAL_IDS.has(arch_id)) {
               SCRATCH_INTERSECTION_TEMP.add(arch_id);
            }
         }

         SCRATCH_MATCHING_INTERNAL_IDS.clear();

         for (const arch_id of SCRATCH_INTERSECTION_TEMP) {
            SCRATCH_MATCHING_INTERNAL_IDS.add(arch_id);
         }

         if (SCRATCH_MATCHING_INTERNAL_IDS.size === 0) {
            SCRATCH_FINAL_MATCHING_SET.clear();

            return SCRATCH_FINAL_MATCHING_SET;
         }
      }
   }

   if (!initialized) {
      for (let i = 0; i < r_archetype_map.archetypes_by_internal_id.length; i++) {
         if (r_archetype_map.archetypes_by_internal_id[i]) {
            SCRATCH_MATCHING_INTERNAL_IDS.add(i);
         }
      }
   }

   SCRATCH_FINAL_MATCHING_SET.clear();

   archetype_loop: for (const internal_id of SCRATCH_MATCHING_INTERNAL_IDS) {
      const archetype = r_archetype_map.archetypes_by_internal_id[internal_id];

      if (!archetype) {
         continue;
      }

      for (let i = 0; i < FINGERPRINT_SIZE; i++) {
         if (((SCRATCH_FINGERPRINT[i]! & archetype.fingerprint.bytes[i]!) >>> 0) !== SCRATCH_FINGERPRINT[i]!) {
            continue archetype_loop;
         }
      }

      const ids = archetype.component_ids;

      for (const without_id of without_list) {
         const bucket = (without_id >>> 5) % FINGERPRINT_SIZE;
         const bit = without_id & 31;

         if (((archetype.fingerprint.bytes[bucket]! & (1 << bit)) >>> 0) !== 0) {
            for (let k = 0; k < ids.length; k++) {
               if (ids[k] === without_id) {
                  continue archetype_loop;
               }
            }
         }
      }

      for (const group of with_or_groups) {
         let group_match = false;

         for (const id of group) {
            let found = false;

            const bucket = (id >>> 5) % FINGERPRINT_SIZE;
            const bit = id & 31;

            if (((archetype.fingerprint.bytes[bucket]! & (1 << bit)) >>> 0) !== 0) {
               for (let k = 0; k < ids.length; k++) {
                  if (ids[k] === id) {
                     found = true;

                     break;
                  }
               }
            }

            if (found) {
               group_match = true;

               break;
            }
         }

         if (!group_match) {
            continue archetype_loop;
         }
      }

      for (const group of without_or_groups) {
         for (const id of group) {
            let found = false;

            const bucket = (id >>> 5) % FINGERPRINT_SIZE;
            const bit = id & 31;

            if ((archetype.fingerprint.bytes[bucket]! & (1 << bit)) !== 0) {
               for (let k = 0; k < ids.length; k++) {
                  if (ids[k] === id) {
                     found = true;

                     break;
                  }
               }
            }

            if (found) {
               continue archetype_loop;
            }
         }
      }

      SCRATCH_FINAL_MATCHING_SET.add(archetype.id);
   }

   return SCRATCH_FINAL_MATCHING_SET;
}

export function archetype_get_target_after_change(
   allocator: IAllocator,
   //
   r_archetype_map: ResourceArchetypeMap,
   current_archetype: Archetype | undefined,
   //
   added?: number[],
   removed?: number[]
): Archetype {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   if (current_archetype) {
      if (
         added
         && added.length > 0
         && (
            !removed
            || removed.length === 0
         )
      ) {
         SCRATCH_SORT_BUFFER.length = 0;

         for (const id of added) {
            SCRATCH_SORT_BUFFER.push(id);
         }

         SCRATCH_SORT_BUFFER.sort((a, b) => a - b);

         const added_key = archetype_calculate_id_from_sorted(SCRATCH_SORT_BUFFER);
         const composite_key = `${current_archetype.internal_id}|${added_key}`;

         const cached_target_id = r_archetype_map.composite_transitions.get(composite_key);

         if (cached_target_id != null) {
            const cached = r_archetype_map.archetypes_by_internal_id[cached_target_id];

            if (cached) {
               return cached;
            }
         }
      }

      let cursor = current_archetype;
      let valid_path = true;

      if (
         removed
         && removed.length > 0
      ) {
         SCRATCH_WALK_LIST.length = 0;

         for (const id of removed) {
            SCRATCH_WALK_LIST.push(id);
         }

         while (SCRATCH_WALK_LIST.length > 0) {
            let found_edge = false;

            const transitions = r_archetype_map.remove_transitions[cursor.internal_id];

            if (transitions) {
               for (let i = 0; i < SCRATCH_WALK_LIST.length; i++) {
                  const id = SCRATCH_WALK_LIST[i]!;
                  const next_id = transitions.get(id);

                  if (next_id != null) {
                     cursor = r_archetype_map.archetypes_by_internal_id[next_id]!;

                     SCRATCH_WALK_LIST[i] = SCRATCH_WALK_LIST[SCRATCH_WALK_LIST.length - 1]!;
                     SCRATCH_WALK_LIST.pop();

                     found_edge = true;

                     break;
                  }
               }
            }

            if (!found_edge) {
               valid_path = false;

               break;
            }
         }
      }

      if (
         valid_path
         && added
         && added.length > 0
      ) {
         SCRATCH_WALK_LIST.length = 0;

         for (const id of added) {
            SCRATCH_WALK_LIST.push(id);
         }

         while (SCRATCH_WALK_LIST.length > 0) {
            let found_edge = false;

            const transitions = r_archetype_map.add_transitions[cursor.internal_id];

            if (transitions) {
               for (let i = 0; i < SCRATCH_WALK_LIST.length; i++) {
                  const id = SCRATCH_WALK_LIST[i]!;
                  const next_id = transitions.get(id);

                  if (next_id != null) {
                     cursor = r_archetype_map.archetypes_by_internal_id[next_id]!;

                     SCRATCH_WALK_LIST[i] = SCRATCH_WALK_LIST[SCRATCH_WALK_LIST.length - 1]!;
                     SCRATCH_WALK_LIST.pop();

                     found_edge = true;

                     break;
                  }
               }
            }

            if (!found_edge) {
               valid_path = false;

               break;
            }
         }
      }

      if (valid_path) {
         if (
            added
            && added.length > 1
            && (
               !removed
               || removed.length === 0
            )
         ) {
            SCRATCH_SORT_BUFFER.length = 0;

            for (const id of added) {
               SCRATCH_SORT_BUFFER.push(id);
            }

            SCRATCH_SORT_BUFFER.sort((a, b) => a - b);

            const added_key = archetype_calculate_id_from_sorted(SCRATCH_SORT_BUFFER);
            const composite_key = `${current_archetype.internal_id}|${added_key}`;

            r_archetype_map.composite_transitions.set(composite_key, cursor.internal_id);
         }

         logger.trace(`graph walk success: ${current_archetype.id} -> ${cursor.id}`);

         return cursor;
      }
   }

   SCRATCH_TARGET_IDS.clear();

   if (current_archetype) {
      for (let i = 0; i < current_archetype.component_ids.length; i++) {
         SCRATCH_TARGET_IDS.add(current_archetype.component_ids[i]!);
      }
   }

   if (added) {
      for (const id of added) {
         SCRATCH_TARGET_IDS.add(id);
      }
   }

   if (removed) {
      for (const id of removed) {
         SCRATCH_TARGET_IDS.delete(id);
      }
   }

   const target = archetype_find_or_create(
      allocator,
      //
      r_archetype_map,
      //
      SCRATCH_TARGET_IDS
   );

   if (
      current_archetype
      && added
      && added.length > 0
      && (
         !removed
         || removed.length === 0
      )
   ) {
      SCRATCH_SORT_BUFFER.length = 0;

      for (const id of added) {
         SCRATCH_SORT_BUFFER.push(id);
      }

      SCRATCH_SORT_BUFFER.sort((a, b) => a - b);

      const added_key = archetype_calculate_id_from_sorted(SCRATCH_SORT_BUFFER);
      const composite_key = `${current_archetype.internal_id}|${added_key}`;

      r_archetype_map.composite_transitions.set(composite_key, target.internal_id);
   }

   return target;
}

export function archetype_cleanup(
   allocator: IAllocator,
   //
   r_archetype_map: ResourceArchetypeMap,
   //
   archetype: Archetype
): void {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   let total_active_count = 0;

   for (let i = 0; i < archetype.pages.length; i++) {
      total_active_count += archetype.pages[i]!.count;
   }

   if (
      total_active_count > 0
      || archetype.id === '|empty|'
   ) {
      return;
   }

   const archetype_id = archetype.id;
   const internal_id = archetype.internal_id;

   logger.trace(`cleaning up empty archetype: ${archetype_id} (${internal_id})`);

   r_archetype_map.archetypes_by_id.delete(archetype_id);

   for (let i = 0; i < archetype.component_ids.length; i++) {
      const id = archetype.component_ids[i]!;
      const list = r_archetype_map.archetypes_by_component_id[id];

      if (list) {
         const idx = list.indexOf(internal_id);

         if (idx !== -1) {
            list.splice(idx, 1);
         }
      }
   }

   const incoming_adds = r_archetype_map.back_transitions_add[internal_id];

   if (incoming_adds) {
      for (const [source_id, comp_id] of incoming_adds.entries()) {
         const source_map = r_archetype_map.add_transitions[source_id];

         if (source_map) {
            source_map.delete(comp_id);
         }
      }
   }

   const incoming_removes = r_archetype_map.back_transitions_remove[internal_id];

   if (incoming_removes) {
      for (const [source_id, comp_id] of incoming_removes.entries()) {
         const source_map = r_archetype_map.remove_transitions[source_id];

         if (source_map) {
            source_map.delete(comp_id);
         }
      }
   }

   for (const key of r_archetype_map.composite_transitions.keys()) {
      if (
         key.startsWith(`${internal_id}|`)
         || r_archetype_map.composite_transitions.get(key) === internal_id
      ) {
         r_archetype_map.composite_transitions.delete(key);
      }
   }

   r_archetype_map.add_transitions.delete(internal_id);
   r_archetype_map.remove_transitions.delete(internal_id);
   r_archetype_map.back_transitions_add.delete(internal_id);
   r_archetype_map.back_transitions_remove.delete(internal_id);
   r_archetype_map.archetypes_by_internal_id.delete(internal_id);

   for (let i = 0; i < archetype.pages.length; i++) {
      const page = archetype.pages[i]!;

      if (page.data_buffer_ptr !== 0) {
         allocator.free(page.data_buffer_ptr);
      }

      page.free();

      allocator.destroy(page);
   }

   allocator.destroy(archetype);

   r_archetype_map.structure_generation++;
}