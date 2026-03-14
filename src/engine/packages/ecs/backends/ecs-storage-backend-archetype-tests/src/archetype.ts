'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/backends/ecs-storage-backend-archetype-tests/src/archetype.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, str, u32, bool } from '@eldritch-engine/type-utils/guerrero/markers';

import { default_logger } from '@eldritch-engine/logger-core/logger';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';

import { Component, type ComponentConstructor } from '@eldritch-engine/ecs-core/types/component';
import { entity_index } from '@eldritch-engine/ecs-core/types/entity';

import { get_component_id, get_component_ctor, ALL_COMPONENTS } from '@eldritch-engine/ecs-core/registries';

import { Archetype, ResourceArchetypeMap } from '@eldritch-engine/ecs-storage-backend-archetype/ecs/resources/archetype';
import { ResourceEntityTimeline } from '@eldritch-engine/ecs-storage-backend-archetype/ecs/resources/entity_timeline';

import {
   archetype_calculate_id,
   archetype_find_or_create,
   archetype_find_matching,
   archetype_get_target_after_change,
   archetype_cleanup,
   archetype_add_entity_to,
   archetype_move_entity_to,
   archetype_remove_entity_from
} from '@eldritch-engine/ecs-storage-backend-archetype/operations/archetype';

import { MAX_ENTITIES, MAX_TIMELINE_RECORDS } from '@eldritch-engine/ecs-storage-backend-archetype/constants';

@Reflectable()
export class ComponentA extends Component {
   value: t<str> = 'A';
}

@Reflectable()
export class ComponentB extends Component {
   count: t<u32> = 0;
}

@Reflectable()
export class ComponentC extends Component {
   active: t<bool> = true;
}

const ID_A = get_component_id(ComponentA);
const ID_B = get_component_id(ComponentB);
const ID_C = get_component_id(ComponentC);

ALL_COMPONENTS[ID_A] = ComponentA;
ALL_COMPONENTS[ID_B] = ComponentB;
ALL_COMPONENTS[ID_C] = ComponentC;

export function make_test() {
   describe('archetype system operations', () => {
      let buffer: ArrayBuffer;
      let allocator: TlsfAllocator;

      let r_archetypes: ResourceArchetypeMap;
      let r_entity_timeline: ResourceEntityTimeline;

      function create_comp<T extends Component>(
         ctor: ComponentConstructor<T>,
         initializer?: Partial<T>
      ): T {
         const instance = allocator.create(ctor);

         if (initializer) {
            Object.assign(instance, initializer);
         }

         return instance;
      }

      before_each(() => {
         default_logger.options.log_level = 5;

         buffer = new ArrayBuffer((1024 * 1024) * 64);
         allocator = new TlsfAllocator(buffer);

         // @ts-expect-error
         r_archetypes = allocator.create(ResourceArchetypeMap);

         r_archetypes.next_archetype_internal_id = 0;
         r_archetypes.structure_generation = 0;

         r_archetypes.zombie_bitset_leafs.length = (MAX_ENTITIES >>> 5) + 1;

         // @ts-expect-error
         r_entity_timeline = allocator.create(ResourceEntityTimeline);

         r_entity_timeline.head_records.length = MAX_ENTITIES;
         r_entity_timeline.records_archetype_id.length = MAX_TIMELINE_RECORDS;
         r_entity_timeline.records_page_index.length = MAX_TIMELINE_RECORDS;
         r_entity_timeline.records_row_index.length = MAX_TIMELINE_RECORDS;
         r_entity_timeline.records_tick_start.length = MAX_TIMELINE_RECORDS;
         r_entity_timeline.records_tick_end.length = MAX_TIMELINE_RECORDS;
         r_entity_timeline.records_prev_index.length = MAX_TIMELINE_RECORDS;

         archetype_find_or_create(allocator, r_archetypes, new Set<number>());
      });

      describe('archetype_calculate_id', () => {
         it('should return |empty| for an empty set of component ids', () => {
            expect(archetype_calculate_id(new Set<number>())).to_be('|empty|', 'empty set should result in |empty| id');
         });

         it('should return the component id string for a single component', () => {
            expect(archetype_calculate_id(new Set([ID_A]))).to_be(String(ID_A), 'single component id');
         });

         it('should sort component ids numerically and join with |', () => {
            const ids1 = new Set([ID_B, ID_A, ID_C]);
            const ids2 = new Set([ID_A, ID_C, ID_B]);

            const sorted = [ID_A, ID_B, ID_C].sort((a, b) => a - b);
            const expected_id = sorted.join('|');

            expect(archetype_calculate_id(ids1)).to_be(expected_id, 'id should be sorted numerically');
            expect(archetype_calculate_id(ids2)).to_be(expected_id, 'order of input set should not affect id');
         });
      });

      describe('archetype_find_or_create', () => {
         it('should create a new archetype if one does not exist and calculate sizes', () => {
            const ids = new Set([ID_A, ID_B]);
            const archetype_id = archetype_calculate_id(ids);

            expect(r_archetypes.archetypes_by_id.has(archetype_id)).to_be(false, 'archetype should not exist initially');

            const archetype = archetype_find_or_create(allocator, r_archetypes, ids);

            expect(archetype).to_be_instance_of(Archetype, 'should return an Archetype instance');
            expect(archetype.id).to_be(archetype_id, 'archetype id should match calculated id');

            const actual_ids = Array.from(archetype.component_ids).sort((a, b) => a! - b!);
            const expected_ids = Array.from(ids).sort((a, b) => a - b);

            expect(actual_ids).to_equal(expected_ids, 'component ids should match input');

            expect(archetype.component_sizes.length).to_be(2);
            // @ts-expect-error
            expect(archetype.component_sizes[0]).to_be(get_component_ctor(actual_ids[0]!)!.z_$schema.total_size);

            expect(r_archetypes.archetypes_by_id.get(archetype_id)).to_be(archetype, 'archetype should be stored in registry');

            const internal = archetype.internal_id;
            expect(r_archetypes.archetypes_by_internal_id[internal]).to_be(archetype);
            expect(r_archetypes.add_transitions[internal]).to_be_defined('add transitions array slot should be initialized');
            expect(r_archetypes.remove_transitions[internal]).to_be_defined('remove transitions array slot should be initialized');

            expect(r_archetypes.archetypes_by_component_id[ID_A]?.includes(internal)).to_be(true, 'should index archetype by ID_A');
            expect(r_archetypes.archetypes_by_component_id[ID_B]?.includes(internal)).to_be(true, 'should index archetype by ID_B');
         });

         it('should return an existing archetype if one matches', () => {
            const ids = new Set([ID_A]);
            const archetype1 = archetype_find_or_create(allocator, r_archetypes, ids);
            const archetype2 = archetype_find_or_create(allocator, r_archetypes, new Set([ID_A]));

            expect(archetype2).to_be(archetype1, 'should return the same instance');
            expect(r_archetypes.archetypes_by_id.size).to_be(2, 'registry size should calculate empty + created archetype');
         });

         it('should correctly update graph transitions when creating archetypes sequentially (implicitly testing archetype_update_graph)', () => {
            const arch_empty = r_archetypes.archetypes_by_id.get('|empty|')!;
            const arch_a = archetype_find_or_create(allocator, r_archetypes, new Set([ID_A]));
            const arch_ab = archetype_find_or_create(allocator, r_archetypes, new Set([ID_A, ID_B]));

            expect(r_archetypes.add_transitions[arch_empty.internal_id]?.get(ID_A)).to_be(arch_a.internal_id, 'empty -> a transition');
            expect(r_archetypes.remove_transitions[arch_a.internal_id]?.get(ID_A)).to_be(arch_empty.internal_id, 'a -> empty transition');

            expect(r_archetypes.add_transitions[arch_a.internal_id]?.get(ID_B)).to_be(arch_ab.internal_id, 'a -> ab transition');
            expect(r_archetypes.remove_transitions[arch_ab.internal_id]?.get(ID_B)).to_be(arch_a.internal_id, 'ab -> a transition');

            const arch_b = archetype_find_or_create(allocator, r_archetypes, new Set([ID_B]));
            expect(r_archetypes.remove_transitions[arch_ab.internal_id]?.get(ID_A)).to_be(arch_b.internal_id, 'ab -> b transition (after b creation)');
            expect(r_archetypes.add_transitions[arch_b.internal_id]?.get(ID_A)).to_be(arch_ab.internal_id, 'b -> ab transition');
         });
      });

      describe('archetype_add_entity_to', () => {
         let archetype_ab: Archetype;

         const entity1_id = 1;

         let components_e1: Map<number, Component>;

         before_each(() => {
            archetype_ab = archetype_find_or_create(
               allocator,
               r_archetypes,
               new Set([ID_A, ID_B])
            );

            components_e1 = new Map<number, Component>([
               [ID_A, create_comp(ComponentA, { value: 'Test_A' })],
               [ID_B, create_comp(ComponentB, { count: 42 })],
            ]);
         });

         it('should add an entity to an archetype allocating a page if needed', () => {
            const { page_index, row } = archetype_add_entity_to(allocator, r_archetypes, r_entity_timeline, entity1_id, archetype_ab.id, components_e1);

            expect(archetype_ab.pages.length).to_be(1, 'page should be allocated');

            const page = archetype_ab.pages[0]!;
            expect(page.entities[row]).to_be(entity1_id, 'entity should be in page entities array');
            expect(page_index).to_be(0);

            const loc = r_entity_timeline.get_current_location(entity_index(entity1_id));
            expect(loc?.archetype_id).to_be(archetype_ab.internal_id, 'entity record should point to archetype internal id');
            expect(loc?.page_index).to_be(0, 'entity record should point to page index');
            expect(loc?.row).to_be(row, 'entity record should point to row index');

            const col_idx_a = archetype_ab.component_ids.indexOf(ID_A);
            const ptr_a = page.data_pointers[col_idx_a]! + (row * archetype_ab.component_sizes[col_idx_a]!);
            // @ts-expect-error
            const view_a = new ComponentA(allocator.buffer, ptr_a, allocator);
            expect(view_a.value).to_be('Test_A');

            const col_idx_b = archetype_ab.component_ids.indexOf(ID_B);
            const ptr_b = page.data_pointers[col_idx_b]! + (row * archetype_ab.component_sizes[col_idx_b]!);
            // @ts-expect-error
            const view_b = new ComponentB(allocator.buffer, ptr_b, allocator);
            expect(view_b.count).to_be(42);

            expect(page.count).to_be(1, 'page active count should be 1');
         });

         /// #if IS_SAFETY_ENABLED
         it('should throw if adding entity with missing components for the archetype', () => {
            const incomplete_components = new Map([[ID_A, create_comp(ComponentA)]]);

            expect(() => archetype_add_entity_to(allocator, r_archetypes, r_entity_timeline, entity1_id, archetype_ab.id, incomplete_components))
               .to_throw(new RegExp(`missing component id '${ID_B}' for archetype`), 'should enforce component requirements');
         });
         /// #endif
      });

      describe('archetype_move_entity_to', () => {
         const entity_id = 1;

         let arch_a: Archetype;
         let arch_ab: Archetype;
         let arch_b: Archetype;

         let comp_a_inst: ComponentA;
         let comp_b_inst: ComponentB;

         before_each(() => {
            comp_a_inst = create_comp(ComponentA, { value: 'Alpha' });
            comp_b_inst = create_comp(ComponentB, { count: 99 });

            arch_a = archetype_find_or_create(allocator, r_archetypes, new Set([ID_A]));
            arch_ab = archetype_find_or_create(allocator, r_archetypes, new Set([ID_A, ID_B]));
            arch_b = archetype_find_or_create(allocator, r_archetypes, new Set([ID_B]));

            archetype_add_entity_to(
               allocator,
               //
               r_archetypes,
               r_entity_timeline,
               //
               entity_id,
               arch_a.id,
               new Map([[ID_A, comp_a_inst]])
            );
         });

         it('should move entity by adding a component (A -> ab) and execute swap-and-pop', () => {
            const final_components_for_ab = new Map<number, Component>([
               [ID_A, comp_a_inst],
               [ID_B, comp_b_inst]
            ]);

            archetype_move_entity_to(
               allocator,
               //
               r_archetypes,
               r_entity_timeline,
               //
               entity_id,
               //
               arch_ab.id,
               final_components_for_ab
            );

            const loc = r_entity_timeline.get_current_location(entity_id);
            expect(loc?.archetype_id).to_be(arch_ab.internal_id, 'lookup should point to ab');

            const page_a = arch_a.pages[0];
            expect(page_a === undefined || page_a.count === 0).to_be(true, 'arch_a page should be empty or cleaned up');

            const page_ab = arch_ab.pages[0]!;
            expect(page_ab.count).to_be(1, 'arch_ab active count should increment');

            const ptr_a = page_ab.data_pointers[arch_ab.component_ids.indexOf(ID_A)]!;
            // @ts-expect-error
            const view_a = new ComponentA(allocator.buffer, ptr_a, allocator);
            expect(view_a.value).to_be('Alpha');

            const ptr_b = page_ab.data_pointers[arch_ab.component_ids.indexOf(ID_B)]!;
            // @ts-expect-error
            const view_b = new ComponentB(allocator.buffer, ptr_b, allocator);
            expect(view_b.count).to_be(99);
         });

         it('should move entity by removing a component (from ab -> b)', () => {
            let final_components_for_ab = new Map<number, Component>([
               [ID_A, comp_a_inst],
               [ID_B, comp_b_inst]
            ]);

            archetype_move_entity_to(allocator, r_archetypes, r_entity_timeline, entity_id, arch_ab.id, final_components_for_ab);

            const final_components_for_b = new Map([[ID_B, comp_b_inst]]);
            archetype_move_entity_to(allocator, r_archetypes, r_entity_timeline, entity_id, arch_b.id, final_components_for_b);

            const loc = r_entity_timeline.get_current_location(entity_id);
            expect(loc?.archetype_id).to_be(arch_b.internal_id, 'lookup should point to b');

            const page_ab = arch_ab.pages[0];
            expect(page_ab === undefined || page_ab.count === 0).to_be(true, 'arch_ab active count should decrement');
            expect(arch_b.pages[0]!.count).to_be(1, 'arch_b active count should increment');

            const ptr_b = arch_b.pages[0]!.data_pointers[arch_b.component_ids.indexOf(ID_B)]!;
            // @ts-expect-error
            const view_b = new ComponentB(allocator.buffer, ptr_b, allocator);
            expect(view_b.count).to_be(99);
         });
      });

      describe('archetype_find_matching', () => {
         let arch_a_id: string;
         let arch_ab_id: string;
         let arch_bc_id: string;
         let arch_abc_id: string;

         before_each(() => {
            arch_a_id = archetype_find_or_create(allocator, r_archetypes, new Set([ID_A])).id;
            arch_ab_id = archetype_find_or_create(allocator, r_archetypes, new Set([ID_A, ID_B])).id;
            arch_bc_id = archetype_find_or_create(allocator, r_archetypes, new Set([ID_B, ID_C])).id;
            arch_abc_id = archetype_find_or_create(allocator, r_archetypes, new Set([ID_A, ID_B, ID_C])).id;
         });

         it('should find archetypes matching a single component', () => {
            const matches_a = archetype_find_matching(r_archetypes, [ID_A]);
            expect(matches_a).to_equal(new Set([arch_a_id, arch_ab_id, arch_abc_id]), 'should find all with a');

            const matches_c = archetype_find_matching(r_archetypes, [ID_C]);
            expect(matches_c).to_equal(new Set([arch_bc_id, arch_abc_id]), 'should find all with c');
         });

         it('should find archetypes matching multiple components (intersection)', () => {
            const matches_ab = archetype_find_matching(r_archetypes, [ID_A, ID_B]);
            expect(matches_ab).to_equal(new Set([arch_ab_id, arch_abc_id]), 'should find all with a and b');
         });

         /// #if IS_SAFETY_ENABLED
         it('should return empty set if a required component is not in any archetype', () => {
            const FAKE_ID = 9999;
            const matches_d = archetype_find_matching(r_archetypes, [FAKE_ID]);
            expect(matches_d.size).to_be(0, 'should be empty for unknown component');

            const matches_ad = archetype_find_matching(r_archetypes, [ID_A, FAKE_ID]);
            expect(matches_ad.size).to_be(0, 'should be empty if ANY component is unknown');
         });
         /// #endif

         it('should return all archetypes if an empty component list is provided', () => {
            const matches_empty = archetype_find_matching(r_archetypes, []);
            expect(matches_empty.size).to_be(5, 'should match all 5 archetypes in registry');
         });
      });

      describe('archetype_get_target_after_change', () => {
         const entity_id = 1;

         let arch_empty: Archetype;
         let arch_a: Archetype;
         let arch_ab: Archetype;
         let arch_abc: Archetype;

         before_each(() => {
            arch_empty = r_archetypes.archetypes_by_id.get('|empty|')!;

            arch_a = archetype_find_or_create(allocator, r_archetypes, new Set([ID_A]));
            arch_ab = archetype_find_or_create(allocator, r_archetypes, new Set([ID_A, ID_B]));
            arch_abc = archetype_find_or_create(allocator, r_archetypes, new Set([ID_A, ID_B, ID_C]));

            archetype_add_entity_to(allocator, r_archetypes, r_entity_timeline, entity_id, arch_a.id, new Map([[ID_A, create_comp(ComponentA)]]));
         });

         it('should find target by adding a single component (graph hit)', () => {
            const target = archetype_get_target_after_change(allocator, r_archetypes, arch_a, [ID_B]);

            expect(target.id).to_be(arch_ab.id, 'a + b -> ab');
         });

         it('should find target by removing a single component (graph hit)', () => {
            let final_components_for_ab = new Map<number, Component>([
               [ID_A, create_comp(ComponentA)],
               [ID_B, create_comp(ComponentB)]
            ]);

            archetype_move_entity_to(allocator, r_archetypes, r_entity_timeline, entity_id, arch_ab.id, final_components_for_ab);

            const target = archetype_get_target_after_change(allocator, r_archetypes, arch_ab, undefined, [ID_B]);

            expect(target.id).to_be(arch_a.id, 'ab - b -> a');
         });

         it('should calculate target for multiple additions (graph miss if direct transition not present)', () => {
            const target = archetype_get_target_after_change(allocator, r_archetypes, arch_a, [ID_B, ID_C]);

            expect(target.id).to_be(arch_abc.id, 'a + b + c -> abC');
         });

         it('should calculate target when adding to an entity in the empty archetype', () => {
            const target = archetype_get_target_after_change(allocator, r_archetypes, arch_empty, [ID_C]);
            const expected_arch_c_id = archetype_calculate_id(new Set([ID_C]));

            expect(target.id).to_be(expected_arch_c_id, 'empty + c -> c');
         });

         it('should calculate target when removing the last component(s) to become empty', () => {
            const target = archetype_get_target_after_change(allocator, r_archetypes, arch_a, undefined, [ID_A]);

            expect(target.id).to_be(arch_empty.id, 'a - a -> empty');
         });

         it('should return current archetype if no changes (no added/removed arrays)', () => {
            const target = archetype_get_target_after_change(allocator, r_archetypes, arch_a);

            expect(target.id).to_be(arch_a.id, 'no changes -> same archetype');
         });

         it('should return current archetype if empty added/removed arrays provided', () => {
            const target = archetype_get_target_after_change(allocator, r_archetypes, arch_a, [], []);

            expect(target.id).to_be(arch_a.id, 'empty changes -> same archetype');
         });
      });

      describe('archetype_cleanup', () => {
         it('should not cleanup |empty| archetype or non-empty archetypes', () => {
            const arch_empty_id = '|empty|';
            const arch_empty = r_archetypes.archetypes_by_id.get(arch_empty_id)!;
            const arch_a = archetype_find_or_create(allocator, r_archetypes, new Set([ID_A]));

            archetype_add_entity_to(allocator, r_archetypes, r_entity_timeline, 1, arch_a.id, new Map([[ID_A, create_comp(ComponentA)]]));

            archetype_cleanup(allocator, r_archetypes, arch_empty);
            expect(r_archetypes.archetypes_by_id.has(arch_empty_id)).to_be(true, '|empty| should persist');

            archetype_cleanup(allocator, r_archetypes, arch_a);
            expect(r_archetypes.archetypes_by_id.has(arch_a.id)).to_be(true, 'populated archetype should persist');
         });

         it('should remove an empty archetype and free its pages', () => {
            const arch_b = archetype_find_or_create(allocator, r_archetypes, new Set([ID_B]));

            archetype_add_entity_to(allocator, r_archetypes, r_entity_timeline, 99, arch_b.id, new Map([[ID_B, create_comp(ComponentB)]]));
            archetype_remove_entity_from(allocator, r_archetypes, r_entity_timeline, 99);

            const arch_b_id = arch_b.id;
            const arch_b_int = arch_b.internal_id;

            archetype_cleanup(allocator, r_archetypes, arch_b);

            expect(r_archetypes.archetypes_by_id.has(arch_b_id)).to_be(false, 'archetype should be removed');
            expect(r_archetypes.archetypes_by_component_id[ID_B]?.includes(arch_b_int)).to_be(false, 'should be removed from component index');

            expect(r_archetypes.add_transitions[arch_b_int]).to_be_undefined('outgoing add transitions should be cleared/undefined');
            expect(r_archetypes.remove_transitions[arch_b_int]).to_be_undefined('outgoing remove transitions should be cleared/undefined');
         });
      });
   });
}