'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/ecs/resources/entity_allocator.ts
 */

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u16, u32, t, blob } from '@eldritch-engine/type-utils/guerrero/markers';

import { Resource } from '@self/types/resource';

import {
   type EntityId,
   ENTITY_MAX_INDEX,
   ENTITY_GEN_MASK,
   entity_index,
   entity_generation,
   entity_id_create
} from '@self/types/entity';

/**
 * manages entity ids using a generation index system to prevent use-after-free bugs
 *
 * stores the current generation for every possible index
 */
@Reflectable()
export class ResourceEntityAllocator extends Resource {
   /**
    * stores the current generation for each index
    *
    * size: ENTITY_MAX_INDEX + 1
    */
   generations!: t<blob<u16>>;

   /**
    * stack of recycled indices available for reuse
    */
   free_indices!: t<u32[]>;

   /**
    * the next fresh index to allocate if the free list is empty
    *
    * starts at 1 because 0 is reserved for entity_id_none
    */
   pending_cursor: t<u32> = 1;

   /**
    * allocates a new entity id
    *
    * if a free index exists, it is reused and combined with its current generation
    *
    * otherwise, a new index is claimed
    */
   allocate(): EntityId {
      let index: number;

      if (this.free_indices.length > 0) {
         index = this.free_indices.pop()!;
      } else {
         index = this.pending_cursor++;

         // safety check for exhaustion
         if (index > ENTITY_MAX_INDEX) {
            throw new Error(`maximum entity capacity (${ENTITY_MAX_INDEX}) reached`);
         }
      }

      const generation = this.generations[index]!;

      return entity_id_create(index, generation);
   }

   /**
    * marks an entity id as dead and recycles its index
    *
    * increments the generation for that index so old ids become invalid
    *
    * @returns true if successful, false if the id was already dead or invalid
    */
   deallocate(id: EntityId): boolean {
      if (!this.is_alive(id)) {
         return false;
      }

      const index = entity_index(id);

      const next_gen = (this.generations[index]! + 1) & ENTITY_GEN_MASK;
      this.generations[index] = next_gen;

      this.free_indices.push(index);

      return true;
   }

   /**
    * checks if an entity id is currently valid
    *
    * an id is valid if its generation matches the current generation stored for its index
    */
   is_alive(id: EntityId): boolean {
      const index = entity_index(id);
      const generation = entity_generation(id);

      if (
         index === 0
         || index >= this.pending_cursor
      ) {
         return false;
      }

      return this.generations[index] === generation;
   }
}