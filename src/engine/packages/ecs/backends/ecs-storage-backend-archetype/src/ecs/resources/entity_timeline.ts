'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/backends/ecs-storage-backend-archetype/src/ecs/resources/entity_timeline.ts
 */

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, blob, u32 } from '@eldritch-engine/type-utils/guerrero/markers';

import { Resource } from '@eldritch-engine/ecs-core/types/resource';
import { entity_index } from '@eldritch-engine/ecs-core/types/entity';

import { MAX_TIMELINE_RECORDS } from '@self/constants';

/** @internal */
export const TICK_MAX = 0xFFFFFFFF;

/** @internal */
export const SCRATCH_ENTITY_LOCATION = {
   archetype_id: 0,
   page_index: 0,
   row: 0
};

/**
 * the timeline tracks the history of entity locations
 */
@Reflectable()
export class ResourceEntityTimeline extends Resource {
   /**
    * defines how many "ticks" of history to retain for an entity before its old records are eligible for vacuuming/recycling
    * 
    * `0` = standard behavior (delete immediately cleans up, no history accessible)
    *
    * `>0` = keep records active for this many ticks after they "die" or "move"
    */
   history_window_ticks!: t<u32>;

   /**
    * pointers to the *latest* record index for a given entity id
    *
    * indexed by entity id
    * 
    * head_records[entity_id] -> record_index
    */
   head_records!: t<blob<u32>>;

   /** 
    * the internal id of the archetype this record belongs to
    *
    * indexed by record index
    */
   records_archetype_id!: t<blob<u32>>;

   /**
    * the index of the ArchetypePage this entity resides in
    *
    * indexed by record index
    */
   records_page_index!: t<blob<u32>>;

   /**
    * the row index within the specific ArchetypePage
    *
    * indexed by record index
    */
   records_row_index!: t<blob<u32>>;

   /**
    * the world tick when this record became valid
    *
    * indexed by record index
    */
   records_tick_start!: t<blob<u32>>;

   /**
    * the world tick when this record became invalid (entity moved or died)
    *
    * if equal to TICK_MAX, the record is currently active
    *
    * indexed by record index
    */
   records_tick_end!: t<blob<u32>>;

   /**
    * pointer to the previous record index for this entity (for time travel lookup)
    *
    * 0 indicates no previous record (start of life)
    *
    * indexed by record index
    */
   records_prev_index!: t<blob<u32>>;

   /** 
    * current number of records used
    *
    * starts at 1 because 0 is used as a null pointer
    */
   next_record_index: t<u32> = 1;

   /**
    * retrieves the current physical location for an entity
    *
    * returns undefined if the entity is dead or invalid
    */
   get_current_location(
      entity_id: number
   ): typeof SCRATCH_ENTITY_LOCATION | undefined {
      const idx = entity_index(entity_id);
      const record_idx = this.head_records[idx]!;

      if (
         record_idx === 0
         || this.records_tick_end[record_idx] !== TICK_MAX
      ) {
         return;
      }

      SCRATCH_ENTITY_LOCATION.archetype_id = this.records_archetype_id[record_idx]!;
      SCRATCH_ENTITY_LOCATION.page_index = this.records_page_index[record_idx]!;
      SCRATCH_ENTITY_LOCATION.row = this.records_row_index[record_idx]!;

      return SCRATCH_ENTITY_LOCATION;
   }

   /**
    * adds a new record to the timeline for an entity
    *
    * effectively moves the entity to a new state
    */
   add_record(
      entity_id: number,
      archetype_id: number,
      page_index: number,
      row_index: number,
      current_tick: number
   ): number {
      const idx = entity_index(entity_id);

      if (this.next_record_index >= MAX_TIMELINE_RECORDS) {
         throw new Error(`timeline capacity exceeded (max: ${MAX_TIMELINE_RECORDS}). increase MAX_TIMELINE_RECORDS in constants`);
      }

      const new_idx = this.next_record_index++;

      const prev_idx = this.head_records[idx]!;

      if (
         prev_idx !== 0
         && this.records_tick_end[prev_idx] === TICK_MAX
      ) {
         this.records_tick_end[prev_idx] = current_tick;
      }

      this.head_records[idx] = new_idx;

      this.records_archetype_id[new_idx] = archetype_id;
      this.records_page_index[new_idx] = page_index;
      this.records_row_index[new_idx] = row_index;
      this.records_tick_start[new_idx] = current_tick;
      this.records_tick_end[new_idx] = TICK_MAX;
      this.records_prev_index[new_idx] = prev_idx;

      return new_idx;
   }

   /**
    * updates the location of the current active record for an entity
    * 
    * used during archetype swap-and-pop operations to keep the timeline consistent without creating a new record
    */
   update_location(
      entity_id: number,
      new_page_index: number,
      new_row: number
   ): void {
      const idx = entity_index(entity_id);
      const record_idx = this.head_records[idx]!;

      if (
         record_idx !== 0
         && this.records_tick_end[record_idx] === TICK_MAX
      ) {
         this.records_page_index[record_idx] = new_page_index;
         this.records_row_index[record_idx] = new_row;
      }
   }

   /**
    * marks the entity as dead at the current tick
    */
   close_record(
      entity_id: number,
      current_tick: number
   ): void {
      const idx = entity_index(entity_id);
      const record_idx = this.head_records[idx]!;

      if (
         record_idx !== 0
         && this.records_tick_end[record_idx] === TICK_MAX
      ) {
         this.records_tick_end[record_idx] = current_tick;
      }
   }

   /**
    * completely clears the history for a specific entity index
    * 
    * used when an entity index is recycled for a new generation
    */
   reset_entity(
      entity_id: number
   ): void {
      const idx = entity_index(entity_id);

      this.head_records[idx] = 0;
   }
}