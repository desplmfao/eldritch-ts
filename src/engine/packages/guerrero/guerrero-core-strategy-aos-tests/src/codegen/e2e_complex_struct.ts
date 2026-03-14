'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/codegen/e2e_complex_struct.ts
 */

import { describe, it, expect, after_all, before_each, spy_on, after_each } from '@eldritch-engine/test/index';

import { promises as fs } from 'node:fs';
import { default as path } from 'node:path';
import { default as os } from 'node:os';

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';

import { base_config } from '@eldritch-engine/builder-core/index';
import { compile_single_file_for_test } from '@eldritch-engine/builder-core/compile_tests';

import { find_git_root } from '@eldritch-engine/utils/misc';

const temp_dirs_to_clean: string[] = [];

export function make_test() {
   after_all(async () => {
      for (const dir of temp_dirs_to_clean) {
         try {
            // await fs.rm(dir, { recursive: true, force: true });
         } catch (e) {
            // ignore
         }
      }
   });

   describe('codegen e2e - complex struct', () => {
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
      let allocator: IAllocator;
      let temp_allocator: IAllocator;
      let component: any;
      let temp_src_dir: string;
      let temp_out_dir: string;

      before_each(async () => {
         temp_src_dir = path.join(import.meta.dir, '../../src/__generated__/mega_struct');
         temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-mega-'));
         temp_dirs_to_clean.push(temp_out_dir);

         await fs.mkdir(temp_src_dir, { recursive: true });
         const temp_src_file = path.join(temp_src_dir, 'components.ts');
         const temp_types_file = path.join(temp_src_dir, 'types.ts');

         await fs.writeFile(temp_types_file, types_code, 'utf-8');
         await fs.writeFile(temp_src_file, source_code, 'utf-8');

         const compiled_file_path = path.join(temp_out_dir, 'components.js');
         const project_root = (await find_git_root(process.cwd())) || process.cwd();

         await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'aos');

         const generated_module = await import(compiled_file_path);
         GeneratedMegaComponent = generated_module.Component;
         GeneratedNestedStruct = generated_module.NestedStruct;

         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 256));
         temp_allocator = new TlsfAllocator(new ArrayBuffer(1024 * 16));
         const ptr = allocator.allocate(GeneratedMegaComponent.z_$schema.total_size, GeneratedMegaComponent);

         component = new GeneratedMegaComponent(
            allocator.buffer,
            ptr,
            allocator,
            //
            undefined,
            undefined,
            //
            false
         );
      });

      const create_source_nested = (id: bigint, tag: string, matrix: [number, number, number, number]) => {
         const view = new GeneratedNestedStruct(
            new ArrayBuffer(GeneratedNestedStruct.z_$schema.total_size),
            0,
            temp_allocator,
            //
            undefined,
            undefined,
            //
            false
         );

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
         component.deep_dynamic_array.get(0).push([4, 5, 6]);
         expect(component.deep_dynamic_array.length).to_be(1, 'deep_dynamic_array outer length');
         expect(component.deep_dynamic_array.get(0).length).to_be(3, 'deep_dynamic_array middle length');
         expect(component.deep_dynamic_array.get(0).get(2).get(2)).to_be(6, 'deep_dynamic_array leaf value');
         expect([...[...component.deep_dynamic_array.get(0)][1]]).to_equal([3], 'deep_dynamic_array slice match');

         component.deep_fixed_array.get(0).z_$copy_from([1, 2]);
         component.deep_fixed_array.get(1).z_$copy_from([3, 4]);
         component.deep_fixed_array.get(1).set(0, 5);
         expect(component.deep_fixed_array.get(0).get(1)).to_be(2, 'deep_fixed_array element check');
         expect(component.deep_fixed_array.get(1).get(0)).to_be(5, 'deep_fixed_array override check');

         component.mixed_array_1.get(0).push('hello');
         component.mixed_array_1.get(1).push('world', '!');
         expect(component.mixed_array_1.get(0).get(0)).to_be('hello', 'fixed array of dynamic elements: get');
         expect([...component.mixed_array_1.get(1)]).to_equal(['world', '!'], 'fixed array of dynamic elements: iterator');

         component.mixed_array_2.push([1, 2, 3, 4]);
         expect([...component.mixed_array_2.get(0)]).to_equal([1, 2, 3, 4], 'dynamic array of fixed elements');

         const nested_array = component.map_of_nested_arrays.emplace('key1');
         nested_array.push(create_source_nested(1n, 'tag1', [1, 2, 3, 4]));
         const retrieved_map_val = component.map_of_nested_arrays.get('key1');
         expect(retrieved_map_val.get(0).id).to_be(1n, 'map of nested arrays: id check');
         expect(retrieved_map_val.get(0).tag).to_be('tag1', 'map of nested arrays: tag check');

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
         expect(component.binary_data.bytes).to_equal(binary_pixels, 'blob: write/read equality');
         expect(component.binary_data.length).to_be(3, 'blob: length check');
      });

      it('free() should deallocate all dynamic sub-properties', () => {
         component.deep_dynamic_array.push([[1]]);
         component.mixed_array_1.get(0).push('test');
         component.mixed_array_2.push([1, 2, 3, 4]);
         component.map_of_nested_arrays.emplace('key').push(create_source_nested(1n, 't', [1, 2, 3, 4]));
         component.set_of_fixed_arrays.add([1, 2, 3]);
         component.union_of_complex_types = [1, 2];
         component.entity_set.add(1);
         component.binary_data = new Uint8Array([1, 2, 3]);

         const free_spy = spy_on(allocator, 'free');
         component.free();

         expect(free_spy.mock.calls.length).to_be_greater_than(16, 'expected multiple calls to allocator.free during recursive destruction');
         free_spy.mock_restore();
      });

      it('should support explicit resource management via Symbol.dispose', () => {
         component.deep_dynamic_array.push([[1]]);
         component.mixed_array_1.get(0).push('test');

         const free_spy = spy_on(component, 'free');

         component[Symbol.dispose]();

         expect(free_spy).to_have_been_called_times(1, 'Symbol.dispose should call free()');
         free_spy.mock_restore();
      });

      it('z_$copy_from() should perform a deep copy of all data', () => {
         const source_component = new GeneratedMegaComponent(
            new ArrayBuffer(GeneratedMegaComponent.z_$schema.total_size),
            0,
            allocator,
            //
            undefined,
            undefined,
            //
            false
         );

         source_component.a_bool = true;
         source_component.aliased_primitive = 777;
         source_component.deep_dynamic_array.push([[10]]);
         source_component.map_of_nested_arrays.emplace('src_key').push(create_source_nested(100n, 'src_tag', [1, 1, 1, 1]));
         source_component.union_of_complex_types = [99];
         source_component.binary_data = new Uint8Array([10, 20]);

         component.z_$copy_from(source_component);

         expect(component.a_bool).to_be(true, 'copy check: bool');
         expect(component.aliased_primitive).to_be(777, 'copy check: aliased primitive');
         expect(component.deep_dynamic_array.get(0).get(0).get(0)).to_be(10, 'copy check: deep array');
         expect(component.map_of_nested_arrays.get('src_key').get(0).id).to_be(100n, 'copy check: map value');
         expect(component.union_of_complex_types.length).to_be(1, 'copy check: union content');
         expect(component.binary_data.bytes).to_equal(new Uint8Array([10, 20]), 'copy check: blob');

         source_component.a_bool = false;
         source_component.deep_dynamic_array.get(0).get(0).push(20);
         source_component.map_of_nested_arrays.get('src_key').get(0).tag = 'src_tag_modified';
         source_component.union_of_complex_types.push(88);
         source_component.binary_data = new Uint8Array([99]);

         expect(component.a_bool).to_be(true, 'persistence check: source bool should not affect copy');
         expect(component.deep_dynamic_array.get(0).get(0).length).to_be(1, 'persistence check: source array push should not affect copy');
         expect(component.map_of_nested_arrays.get('src_key').get(0).tag).to_be('src_tag', 'persistence check: source map change should not affect copy');
         expect(component.union_of_complex_types.length).to_be(1, 'persistence check: source union change should not affect copy');
         expect(component.binary_data.bytes).to_equal(new Uint8Array([10, 20]), 'persistence check: source blob change');
      });
   });
}