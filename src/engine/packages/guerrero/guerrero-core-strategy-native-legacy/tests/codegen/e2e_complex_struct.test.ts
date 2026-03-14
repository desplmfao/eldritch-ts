'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/tests/codegen/e2e_complex_struct.test.ts
 */

import { describe, it, expect, after_all, before_each, after_each } from '@eldritch-engine/test/index';

import { promises as fs } from 'node:fs';
import { default as path } from 'node:path';
import { default as os } from 'node:os';

import { base_config } from '@eldritch-engine/builder-core/index';
import { compile_single_file_for_test } from '@eldritch-engine/builder-core/compile_tests';

import { find_git_root } from '@eldritch-engine/utils/misc';

const temp_dirs_to_clean: string[] = [];

after_all(async () => {
   for (const dir of temp_dirs_to_clean) {
      try {
         // await fs.rm(dir, { recursive: true, force: true });
      } catch (e) {
         // ignore
      }
   }
});

describe('codegen e2e - native strategy complex struct (multi-file)', () => {
   const types_code = `\
import type { u32, t } from '@eldritch-engine/type-utils/guerrero/markers';

export type u32alias = t<u32>;
`;

   const source_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u8, u16, u32, u64, f32, f64, i16, bool, str, blob, fixed_arr, arr, map, set, sparseset, t } from '@eldritch-engine/type-utils/guerrero/markers';

import type { u32alias } from './types';

@Reflectable()
export class NestedStruct {
   id!: t<u64>;
   tag!: t<str>;
   matrix!: t<fixed_arr<f32, 4>>;
}

@Reflectable()
export class Component {
   a_u8!: t<u8>;
   a_f64!: t<f64>;
   a_bool!: t<bool>;
   aliased_primitive!: t<u32alias>;
   deep_dynamic_array!: t<u32[][][]>;
   deep_fixed_array!: t<fixed_arr<fixed_arr<i16, 2>, 2>>;
   mixed_array_1!: t<fixed_arr<str[], 2>>;
   mixed_array_2!: t<arr<fixed_arr<u8, 4>>>;
   map_of_nested_arrays!: t<map<str, NestedStruct[]>>;
   set_of_fixed_arrays!: t<set<fixed_arr<f32, 3>>>;
   union_of_complex_types!: t<NestedStruct | u32[] | map<u16, str> | null>;
   entity_set!: t<sparseset>;
   binary_data!: t<blob>;
}\
`;

   let GeneratedMegaComponent: any;
   let GeneratedNestedStruct: any;
   let component: any;
   let temp_src_dir: string;
   let temp_out_dir: string;

   before_each(async () => {
      temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
      temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-native-mega-'));
      temp_dirs_to_clean.push(temp_out_dir);

      await fs.mkdir(temp_src_dir, { recursive: true });
      const temp_src_file = path.join(temp_src_dir, 'components.ts');
      const temp_types_file = path.join(temp_src_dir, 'types.ts');

      await fs.writeFile(temp_types_file, types_code, 'utf-8');
      await fs.writeFile(temp_src_file, source_code, 'utf-8');

      const compiled_file_path = path.join(temp_out_dir, 'components.js');
      const project_root = (await find_git_root(process.cwd())) || process.cwd();

      await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'native');

      const generated_module = await import(compiled_file_path);
      GeneratedMegaComponent = generated_module.Component;
      GeneratedNestedStruct = generated_module.NestedStruct;

      component = new GeneratedMegaComponent();
   });

   after_each(async () => {
      // await fs.rm(temp_src_dir, { recursive: true, force: true });
   });

   const create_source_nested = (id: bigint, tag: string, matrix: [number, number, number, number]) => {
      const view = new GeneratedNestedStruct();

      view.id = id;
      view.tag = tag;
      view.matrix = matrix;

      return view;
   };

   it('should correctly set and get all properties of the mega complex struct', () => {
      component.a_u8 = 128;
      component.a_f64 = Math.PI;
      component.a_bool = true;
      component.aliased_primitive = 99999;

      expect(component.a_u8).to_be(128, 'prop a_u8 value match');
      expect(component.a_f64).to_be(Math.PI, 'prop a_f64 value match');
      expect(component.a_bool).to_be(true, 'prop a_bool value match');
      expect(component.aliased_primitive).to_be(99999, 'prop aliased_primitive value match');

      component.deep_dynamic_array.push([[1, 2], [3]]);
      component.deep_dynamic_array[0].push([4, 5, 6]);
      expect(component.deep_dynamic_array.length).to_be(1, 'deep_dynamic_array outer length');
      expect(component.deep_dynamic_array[0].length).to_be(3, 'deep_dynamic_array middle length');
      expect(component.deep_dynamic_array[0][2][2]).to_be(6, 'deep_dynamic_array leaf value');
      expect([...[...component.deep_dynamic_array[0]][1]]).to_equal([3], 'deep_dynamic_array slice match');

      component.deep_fixed_array[0] = [1, 2];
      component.deep_fixed_array[1] = [3, 4];
      component.deep_fixed_array[1][0] = 5;
      expect(component.deep_fixed_array[0][1]).to_be(2, 'deep_fixed_array element check');
      expect(component.deep_fixed_array[1][0]).to_be(5, 'deep_fixed_array override check');

      component.mixed_array_1[0].push('hello');
      component.mixed_array_1[1].push('world', '!');
      expect(component.mixed_array_1[0][0]).to_be('hello', 'fixed array of dynamic elements: get');
      expect([...component.mixed_array_1[1]]).to_equal(['world', '!'], 'fixed array of dynamic elements: iterator');

      component.mixed_array_2.push([1, 2, 3, 4]);
      expect([...component.mixed_array_2[0]]).to_equal([1, 2, 3, 4], 'dynamic array of fixed elements');

      const nested_array = component.map_of_nested_arrays.emplace('key1');
      nested_array.push(create_source_nested(1n, 'tag1', [1, 2, 3, 4]));
      const retrieved_map_val = component.map_of_nested_arrays.get('key1');
      expect(retrieved_map_val[0].id).to_be(1n, 'map of nested arrays: id check');
      expect(retrieved_map_val[0].tag).to_be('tag1', 'map of nested arrays: tag check');

      component.set_of_fixed_arrays.add([1.1, 2.2, 3.3]);
      expect(component.set_of_fixed_arrays.has([1.1, 2.2, 3.3])).to_be(true, 'set of fixed arrays: existence check');
      expect(component.set_of_fixed_arrays.has([4, 5, 6])).to_be(false, 'set of fixed arrays: miss check');

      component.entity_set.add(1001);
      expect(component.entity_set.has(1001)).to_be(true, 'sparseset inclusion check');

      component.union_of_complex_types = create_source_nested(99n, 'union_struct', [9, 8, 7, 6]);
      expect(component.union_of_complex_types.id).to_be(99n, 'union: struct variant check');

      component.union_of_complex_types = [11, 22];
      expect([...component.union_of_complex_types]).to_equal([11, 22], 'union: array variant check');

      component.union_of_complex_types = null;
      expect(component.union_of_complex_types).to_be_undefined('union: null variant check');

      const map_in_union = component.union_of_complex_types = new Map([[1, 'one']]);
      expect(map_in_union.get(1)).to_be('one', 'union: map variant check');

      const binary_pixels = new Uint8Array([0xFF, 0x00, 0xAA]);
      component.binary_data = binary_pixels;
      expect(component.binary_data).to_equal(binary_pixels, 'blob: write/read equality');
      expect(component.binary_data).not.to_be(binary_pixels, 'blob: assignment MUST copy (value semantics)');
   });

   it('z_$copy_from() should perform a deep copy of all data', () => {
      const source_component = new GeneratedMegaComponent();

      source_component.a_bool = true;
      source_component.aliased_primitive = 777;
      source_component.deep_dynamic_array.push([[10]]);
      source_component.map_of_nested_arrays.emplace('src_key').push(create_source_nested(100n, 'src_tag', [1, 1, 1, 1]));
      source_component.union_of_complex_types = [99];
      source_component.binary_data = new Uint8Array([10, 20]);

      component.z_$copy_from(source_component);

      expect(component.a_bool).to_be(true, 'copy check: bool');
      expect(component.aliased_primitive).to_be(777, 'copy check: aliased primitive');
      expect(component.deep_dynamic_array[0][0][0]).to_be(10, 'copy check: deep array');
      expect(component.map_of_nested_arrays.get('src_key')[0].id).to_be(100n, 'copy check: map value');
      expect(component.union_of_complex_types.length).to_be(1, 'copy check: union content');
      expect(component.binary_data).to_equal(new Uint8Array([10, 20]), 'copy check: blob');

      source_component.a_bool = false;
      source_component.deep_dynamic_array[0][0].push(20);
      source_component.map_of_nested_arrays.get('src_key')[0].tag = 'modified';
      source_component.union_of_complex_types.push(88);
      source_component.binary_data = new Uint8Array([99]);

      expect(component.a_bool).to_be(true, 'persistence check: source bool should not affect copy');
      expect(component.deep_dynamic_array[0][0].length).to_be(1, 'persistence check: source array push should not affect copy');
      expect(component.map_of_nested_arrays.get('src_key')[0].tag).to_be('src_tag', 'persistence check: source map change should not affect copy');
      expect(component.union_of_complex_types.length).to_be(1, 'persistence check: source union change should not affect copy');
      expect(component.binary_data).to_equal(new Uint8Array([10, 20]), 'persistence check: source blob change');
   });
});