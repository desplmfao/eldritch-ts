'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/tests/run_tests.test.ts
 */

import { make_test as test_codegen_e2e_abstract_indexed_arr } from '@self/codegen/e2e_abstract_indexed_arr';
import { make_test as test_codegen_e2e_abstract_registry } from '@self/codegen/e2e_abstract_registry';
import { make_test as test_codegen_e2e_abstract_types } from '@self/codegen/e2e_abstract_types';
import { make_test as test_codegen_e2e_bitpacking } from '@self/codegen/e2e_bitpacking';
import { make_test as test_codegen_e2e_complex_struct } from '@self/codegen/e2e_complex_struct';
import { make_test as test_codegen_e2e_default_values } from '@self/codegen/e2e_default_values';
import { make_test as test_codegen_e2e_dynamic_arrays } from '@self/codegen/e2e_dynamic_arrays';
import { make_test as test_codegen_e2e_dynamic_blob } from '@self/codegen/e2e_dynamic_blob';
import { make_test as test_codegen_e2e_dynamic_map } from '@self/codegen/e2e_dynamic_map';
import { make_test as test_codegen_e2e_dynamic_set } from '@self/codegen/e2e_dynamic_set';
import { make_test as test_codegen_e2e_dynamic_sparseset } from '@self/codegen/e2e_dynamic_sparseset';
import { make_test as test_codegen_e2e_dynamic_string } from '@self/codegen/e2e_dynamic_string';
import { make_test as test_codegen_e2e_enum_array } from '@self/codegen/e2e_enum_array';
import { make_test as test_codegen_e2e_fixed_arrays } from '@self/codegen/e2e_fixed_arrays';
import { make_test as test_codegen_e2e_fixed_primitives } from '@self/codegen/e2e_fixed_primitives';
import { make_test as test_codegen_e2e_fixed_string } from '@self/codegen/e2e_fixed_string';
import { make_test as test_codegen_e2e_intersection_mixin } from '@self/codegen/e2e_intersection_mixin';
import { make_test as test_codegen_e2e_name_clashing } from '@self/codegen/e2e_name_clashing';
import { make_test as test_codegen_e2e_omit } from '@self/codegen/e2e_omit';
import { make_test as test_codegen_e2e_pick } from '@self/codegen/e2e_pick';
import { make_test as test_codegen_e2e_ref } from '@self/codegen/e2e_ref';
import { make_test as test_codegen_e2e_ref_abstract } from '@self/codegen/e2e_ref_abstract';
import { make_test as test_codegen_e2e_string_literal } from '@self/codegen/e2e_string_literal';
import { make_test as test_codegen_e2e_tuple } from '@self/codegen/e2e_tuple';
import { make_test as test_codegen_e2e_view_inspector } from '@self/codegen/e2e_view_inspector';
import { make_test as test_codegen_e2e_zombie_class_alias } from '@self/codegen/e2e_zombie_class_alias';

import { make_test as test_skeleton_abstract_type } from '@self/runtime/skeletons/abstract_type';
import { make_test as test_skeleton_dynamic_array_of } from '@self/runtime/skeletons/dynamic-array-of';
import { make_test as test_skeleton_dynamic_array_primitive } from '@self/runtime/skeletons/dynamic-array-primitive';
import { make_test as test_skeleton_dynamic_array_string } from '@self/runtime/skeletons/dynamic-array-string';
import { make_test as test_skeleton_dynamic_blob } from '@self/runtime/skeletons/dynamic-blob';
import { make_test as test_skeleton_dynamic_map_primitive_of } from '@self/runtime/skeletons/dynamic-map-primitive-of';
import { make_test as test_skeleton_dynamic_map_primitive_primitive } from '@self/runtime/skeletons/dynamic-map-primitive-primitive';
import { make_test as test_skeleton_dynamic_map_primitive_string } from '@self/runtime/skeletons/dynamic-map-primitive-string';
import { make_test as test_skeleton_dynamic_map_string_of } from '@self/runtime/skeletons/dynamic-map-string-of';
import { make_test as test_skeleton_dynamic_map_string_primitive } from '@self/runtime/skeletons/dynamic-map-string-primitive';
import { make_test as test_skeleton_dynamic_map_string_string } from '@self/runtime/skeletons/dynamic-map-string-string';
import { make_test as test_skeleton_dynamic_set_of } from '@self/runtime/skeletons/dynamic-set-of';
import { make_test as test_skeleton_dynamic_set_primitive } from '@self/runtime/skeletons/dynamic-set-primitive';
import { make_test as test_skeleton_dynamic_set_string } from '@self/runtime/skeletons/dynamic-set-string';
import { make_test as test_skeleton_dynamic_sparseset } from '@self/runtime/skeletons/dynamic-sparseset';
import { make_test as test_skeleton_dynamic_string_ascii } from '@self/runtime/skeletons/dynamic-string-ascii';
import { make_test as test_skeleton_dynamic_string } from '@self/runtime/skeletons/dynamic-string';
import { make_test as test_skeleton_enum } from '@self/runtime/skeletons/enum';
import { make_test as test_skeleton_fixed_array_of } from '@self/runtime/skeletons/fixed-array-of';
import { make_test as test_skeleton_fixed_array_primitive } from '@self/runtime/skeletons/fixed-array-primitive';
import { make_test as test_skeleton_fixed_array_string } from '@self/runtime/skeletons/fixed-array-string';
import { make_test as test_skeleton_union } from '@self/runtime/skeletons/union';

import { make_test as test_visitors_index_accessor_rewriter_for_of } from '@self/runtime/visitors/index_accessor_rewriter/nodes/ForOfStatement';
import { make_test as test_visitors_index_accessor_rewriter_for_in } from '@self/runtime/visitors/index_accessor_rewriter/nodes/ForInStatement';
import { make_test as test_visitors_index_accessor_rewriter_for } from '@self/runtime/visitors/index_accessor_rewriter/nodes/ForStatement';
import { make_test as test_visitors_index_accessor_rewriter_switch } from '@self/runtime/visitors/index_accessor_rewriter/nodes/SwitchStatement';
import { make_test as test_visitors_index_accessor_rewriter_catch } from '@self/runtime/visitors/index_accessor_rewriter/nodes/CatchClause';
import { make_test as test_visitors_index_accessor_rewriter_conditional } from '@self/runtime/visitors/index_accessor_rewriter/nodes/ConditionalExpression';
import { make_test as test_visitors_index_accessor_rewriter_binary } from '@self/runtime/visitors/index_accessor_rewriter/nodes/BinaryExpression';
import { make_test as test_visitors_index_accessor_rewriter_sequence } from '@self/runtime/visitors/index_accessor_rewriter/nodes/SequenceExpression';
import { make_test as test_visitors_index_accessor_rewriter_variable } from '@self/runtime/visitors/index_accessor_rewriter/nodes/VariableDeclarator';
import { make_test as test_visitors_index_accessor_rewriter_await } from '@self/runtime/visitors/index_accessor_rewriter/nodes/AwaitExpression';
import { make_test as test_visitors_index_accessor_rewriter_functions } from '@self/runtime/visitors/index_accessor_rewriter/nodes/Functions';
import { make_test as test_visitors_index_accessor_rewriter_assertions } from '@self/runtime/visitors/index_accessor_rewriter/nodes/TypeAssertions';

async function main() {
   test_codegen_e2e_abstract_indexed_arr();
   test_codegen_e2e_abstract_registry();
   test_codegen_e2e_abstract_types();
   test_codegen_e2e_bitpacking();
   test_codegen_e2e_complex_struct();
   test_codegen_e2e_default_values();
   test_codegen_e2e_dynamic_arrays();
   test_codegen_e2e_dynamic_blob();
   test_codegen_e2e_dynamic_map();
   test_codegen_e2e_dynamic_set();
   test_codegen_e2e_dynamic_sparseset();
   test_codegen_e2e_dynamic_string();
   test_codegen_e2e_enum_array();
   test_codegen_e2e_fixed_arrays();
   test_codegen_e2e_fixed_primitives();
   test_codegen_e2e_fixed_string();
   test_codegen_e2e_intersection_mixin();
   test_codegen_e2e_name_clashing();
   test_codegen_e2e_omit();
   test_codegen_e2e_pick();
   test_codegen_e2e_ref();
   test_codegen_e2e_ref_abstract();
   test_codegen_e2e_string_literal();
   test_codegen_e2e_tuple();
   test_codegen_e2e_view_inspector();
   test_codegen_e2e_zombie_class_alias();

   //

   test_skeleton_abstract_type();
   test_skeleton_dynamic_array_of();
   test_skeleton_dynamic_array_primitive();
   test_skeleton_dynamic_array_string();
   test_skeleton_dynamic_blob();
   test_skeleton_dynamic_map_primitive_of();
   test_skeleton_dynamic_map_primitive_primitive();
   test_skeleton_dynamic_map_primitive_string();
   test_skeleton_dynamic_map_string_of();
   test_skeleton_dynamic_map_string_primitive();
   test_skeleton_dynamic_map_string_string();
   test_skeleton_dynamic_set_of();
   test_skeleton_dynamic_set_primitive();
   test_skeleton_dynamic_set_string();
   test_skeleton_dynamic_sparseset();
   test_skeleton_dynamic_string_ascii();
   test_skeleton_dynamic_string();
   test_skeleton_enum();
   test_skeleton_fixed_array_of();
   test_skeleton_fixed_array_primitive();
   test_skeleton_fixed_array_string();
   test_skeleton_union();

   //

   test_visitors_index_accessor_rewriter_for_of();
   test_visitors_index_accessor_rewriter_for_in();
   test_visitors_index_accessor_rewriter_for();
   test_visitors_index_accessor_rewriter_switch();
   test_visitors_index_accessor_rewriter_catch();
   test_visitors_index_accessor_rewriter_conditional();
   test_visitors_index_accessor_rewriter_binary();
   test_visitors_index_accessor_rewriter_sequence();
   test_visitors_index_accessor_rewriter_variable();
   test_visitors_index_accessor_rewriter_await();
   test_visitors_index_accessor_rewriter_functions();
   test_visitors_index_accessor_rewriter_assertions();
}

await main();