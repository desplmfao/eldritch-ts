'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/backends/ecs-storage-backend-archetype/src/ecs/resources/archetype.ts
 */

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, str, u32, map, blob, ref } from '@eldritch-engine/type-utils/guerrero/markers';
import { Struct } from '@eldritch-engine/type-utils/guerrero/struct';

import type { EntityId } from '@eldritch-engine/ecs-core/types/entity';
import { Resource } from '@eldritch-engine/ecs-core/types/resource';

/** 
 * represents a fixed-capacity contiguous block of memory holding data for a specific archetype
 */
@Reflectable()
export class ArchetypePage extends Struct {
   /** number of active entities currently stored in this page (0 to PAGE_CAPACITY) */
   count: t<u32> = 0;

   /** dense array of entity ids mapping row index -> entity id */
   entities!: t<EntityId[]>;

   /** 
    * dense array of pointers to the start of each component column within the data buffer
    *
    * this array is strictly parallel to Archetype.component_ids 
    */
   data_pointers!: t<u32[]>;

   /** pointer to the raw, massive memory block holding all column data for this page */
   data_buffer_ptr!: t<u32>;
}

/** represents a collection of entities that share the exact same set of components */
@Reflectable()
export class Archetype extends Struct {
   /** the unique identifier for this archetype (pipe-separated string of sorted component ids) */
   id: t<str> = 'empty';

   /** 
    * a unique numeric identifier for this archetype
    *
    * used for fast bitmask filtering in reactive queries
    */
   internal_id!: t<u32>;

   /** 
    * bitmask representing the presence of component ids (modulo 128)
    *
    * used for fast rejection during query matching
    */
   fingerprint!: t<blob<u32>>;

   /** the set of component ids defining this archetype */
   component_ids!: t<u32[]>;

   /** 
    * the size in bytes of each component type
    *
    * strictly parallel to component_ids
    *
    * cached here to avoid registry lookups during hot loops
    */
   component_sizes!: t<u32[]>;

   /** 
    * the alignment requirement of each component type
    *
    * strictly parallel to component_ids
    */
   component_alignments!: t<u32[]>;

   /**
    * list of allocated pages belonging to this archetype
    */
   pages!: t<ref<ArchetypePage>[]>;

   /**
    * sparse array tracking the world tick of the last write to a specific component array
    *
    * indexed by component id
    */
   last_write_tick!: t<u32[]>;

   /**
    * count of entities marked for deletion (tombstoned) in this archetype
    *
    * utilized for lazy deletion strategies
    */
   zombie_count!: t<u32>;
}

/** 
 * resource responsible for managing Archetypes within the World
 *
 * tracks archetypes by their id and maps entities to their current archetype
 */
@Reflectable()
export class ResourceArchetypeMap extends Resource {
   /** maps ArchetypeId string to the Archetype data structure */
   archetypes_by_id!: t<map<str, ref<Archetype>>>;

   /** 
    * fast-path lookup for hot loops
    * 
    * stores archetypes indexed by their internal numeric id 
    */
   archetypes_by_internal_id!: t<ref<Archetype>[]>;

   /** 
    * sparse array mapping component id to a list of archetype internal ids that contain it 
    * 
    * archetypes_by_component_id[component_id] = [arch_internal_id, ...]
    */
   archetypes_by_component_id!: t<u32[][]>;

   /** 
    * caches transitions for adding a single component
    * 
    * array indexed by source archetype internal id
    *
    * values are maps: component_id -> target archetype internal id
    */
   add_transitions!: t<map<u32, u32>[]>;

   /**
    * caches composite transitions for adding multiple components (bundles)
    * 
    * map key: `${source_internal_id}|${sorted_added_ids_string}`
    *
    * value: target archetype internal id
    */
   composite_transitions!: t<map<str, u32>>;

   /**
    * reverse lookup for add transitions to make archetype cleanup faster
    * 
    * array indexed by target archetype internal id
    *
    * values are maps: source archetype internal id -> component id
    */
   back_transitions_add!: t<map<u32, u32>[]>;

   /** 
    * caches transitions for removing a single component 
    *
    * array indexed by source archetype internal id
    *
    * values are maps: component_id -> target archetype internal id
    */
   remove_transitions!: t<map<u32, u32>[]>;

   /**
    * reverse lookup for remove transitions to make archetype cleanup faster
    * 
    * array indexed by target archetype internal id
    *
    * values are maps: source archetype internal id -> component id
    */
   back_transitions_remove!: t<map<u32, u32>[]>;

   /** counter for the next available archetype internal id */
   next_archetype_internal_id!: t<u32>;

   /** 
    * incremented whenever a new archetype is created or destroyed
    *
    * used to invalidate structural query caches without checking component data
    */
   structure_generation!: t<u32>;

   /**
    * bitset tracking entities that are deleted but not compacted
    *
    * used by query iterators to skip dead entities
    */
   zombie_bitset_leafs!: t<blob<u32>>;
}