'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/index.ts
 */

import { describe } from '@eldritch-engine/test/index';

import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { make_test as world_base_test } from '@self/world/base';

import { make_test as world_component_deferred_test } from '@self/world/component/deferred';
import { make_test as world_component_direct_test } from '@self/world/component/direct';
import { make_test as world_component_find_test } from '@self/world/component/find';
import { make_test as world_component_has_test } from '@self/world/component/has';

import { make_test as world_entity_deferred_test } from '@self/world/entity/deferred';
import { make_test as world_entity_direct_test } from '@self/world/entity/direct';
import { make_test as world_entity_spawn_recursive_test } from '@self/world/entity/spawn/recursive';
import { make_test as world_entity_spawn_single_test } from '@self/world/entity/spawn/single';

import { make_test as world_features_collaring_base_test } from '@self/world/features/collaring/base';
import { make_test as world_features_grouping_base_test } from '@self/world/features/grouping/base';
import { make_test as world_features_relationship_hierarchy_test } from '@self/world/features/relationship/hierarchy';
import { make_test as world_features_relationship_siblings_test } from '@self/world/features/relationship/siblings';
import { make_test as world_features_relationship_reparenting_test } from '@self/world/features/relationship/reparenting';
import { make_test as world_features_relationship_constraints_test } from '@self/world/features/relationship/constraints';
import { make_test as world_features_relationship_cycles_test } from '@self/world/features/relationship/cycles';
import { make_test as world_features_bundle_test } from '@self/world/features/bundle';

import { make_test as world_query_entity_view_test } from '@self/world/query/entity_view';
import { make_test as world_query_view_test } from '@self/world/query/view';
import { make_test as world_query_reactivity_test } from '@self/world/query/reactivity';
import { make_test as world_query_reactivity_mutation_test } from '@self/world/query/reactivity_mutation';
import { make_test as world_query_complex_filters_test } from '@self/world/query/complex_filters';
import { make_test as world_query_edge_cases_test } from '@self/world/query/edge_cases';
import { make_test as world_query_safety_mutation_test } from '@self/world/query/safety_mutation';
import { make_test as world_query_related_test } from '@self/world/query/related';
import { make_test as world_query_recursive_test } from '@self/world/query/recursive';
import { make_test as world_query_prewarming_test } from '@self/world/query/prewarming';

import { make_test as world_resource_registration_test } from '@self/world/resource/registration';
import { make_test as world_resource_filters_test } from '@self/world/resource/filters';
import { make_test as world_resource_removal_test } from '@self/world/resource/removal';

import { make_test as world_system_locals_test } from '@self/world/system/locals';
import { make_test as world_system_run_if_test } from '@self/world/system/run_if';
import { make_test as world_system_dynamic_test } from '@self/world/system/dynamic';
import { make_test as world_state_basic_test } from '@self/world/state/basic';

import { make_test as world_history_basic_test } from '@self/world/history/basic';

import { make_test as parts_master_scheduler_test } from '@self/parts/master_scheduler';
import { make_test as parts_plugin_management_test } from '@self/parts/plugin_management';
import { make_test as parts_scheduler_test } from '@self/parts/scheduler';
import { make_test as parts_system_ordering_complex_test } from '@self/parts/system_ordering_complex';
import { make_test as world_real_delta_timing_test } from '@self/parts/real_delta_timing';
import { make_test as parts_reactive_subticks_test } from '@self/parts/reactive_subticks';
import { make_test as parts_system_sets_test } from '@self/parts/system_sets';

import { make_test as world_edge_cases_generation_recycling_test } from '@self/world/edge_cases/generation_recycling';
import { make_test as world_edge_cases_corruption_test } from '@self/world/edge_cases/corruption';
import { make_test as world_edge_cases_component_view_order_test } from '@self/world/edge_cases/component_view_ordering';

import { make_test as world_stress_graph_test } from '@self/world/stress/graph';
import { make_test as world_stress_massive_churn_test } from '@self/world/stress/massive_churn';
import { make_test as world_stress_fragmentation_test } from '@self/world/stress/fragmentation';
import { make_test as world_stress_steady_state_test } from '@self/world/stress/steady_state';

import { make_test as world_event_lifecycle_test } from '@self/world/event/lifecycle';
import { make_test as world_event_isolation_test } from '@self/world/event/isolation';

import { make_test as world_command_buffer_mixed_operations_test } from '@self/world/command_buffer/mixed_operations';

export async function run_all_tests(
   storage_backend: IWorldStorageBackend,
) {
   describe('ecs core', () => {
      describe('engine parts', () => {
         parts_master_scheduler_test(storage_backend);
         parts_plugin_management_test(storage_backend);
         parts_scheduler_test(storage_backend);
         parts_system_ordering_complex_test(storage_backend);
         world_real_delta_timing_test(storage_backend);
         parts_reactive_subticks_test(storage_backend);
         parts_system_sets_test(storage_backend);
      });

      describe('world', () => {
         world_base_test(storage_backend);

         describe('components', () => {
            world_component_deferred_test(storage_backend);
            world_component_direct_test(storage_backend);
            world_component_find_test(storage_backend);
            world_component_has_test(storage_backend);
         });

         describe('entities', () => {
            world_entity_deferred_test(storage_backend);
            world_entity_direct_test(storage_backend);
            world_entity_spawn_recursive_test(storage_backend);
            world_entity_spawn_single_test(storage_backend);
         });

         describe('resources', () => {
            world_resource_registration_test(storage_backend);
            world_resource_filters_test(storage_backend);
            world_resource_removal_test(storage_backend);
         });

         describe('system', () => {
            world_system_locals_test(storage_backend);
            world_system_run_if_test(storage_backend);
            world_system_dynamic_test(storage_backend);
         });

         describe('state', () => {
            world_state_basic_test(storage_backend);
         });

         describe('features', () => {
            world_features_collaring_base_test(storage_backend);
            world_features_grouping_base_test(storage_backend);

            describe('relationship', () => {
               world_features_relationship_hierarchy_test(storage_backend);
               world_features_relationship_siblings_test(storage_backend);
               world_features_relationship_reparenting_test(storage_backend);
               world_features_relationship_constraints_test(storage_backend);
               world_features_relationship_cycles_test(storage_backend);
            });

            world_features_bundle_test(storage_backend);
         });

         describe('queries', () => {
            world_query_entity_view_test(storage_backend);
            world_query_view_test(storage_backend);
            world_query_reactivity_test(storage_backend);
            world_query_reactivity_mutation_test(storage_backend);
            world_query_complex_filters_test(storage_backend);
            world_query_edge_cases_test(storage_backend);
            world_query_safety_mutation_test(storage_backend);
            world_query_related_test(storage_backend);
            world_query_recursive_test(storage_backend);
            world_query_prewarming_test(storage_backend);
         });

         describe('history', () => {
            world_history_basic_test(storage_backend);
         });

         describe('events', () => {
            world_event_lifecycle_test(storage_backend);
            world_event_isolation_test(storage_backend);
         });

         describe('command buffer', () => {
            world_command_buffer_mixed_operations_test(storage_backend);
         });

         describe('edge cases', () => {
            world_edge_cases_generation_recycling_test(storage_backend);
            world_edge_cases_corruption_test(storage_backend);
            world_edge_cases_component_view_order_test(storage_backend);
         });

         describe('stress', () => {
            world_stress_massive_churn_test(storage_backend);
            world_stress_graph_test(storage_backend);
            world_stress_fragmentation_test(storage_backend);
            world_stress_steady_state_test(storage_backend);
         });
      });
   });
}