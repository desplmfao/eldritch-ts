'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/tests/codegen/e2e_fixed_arrays.test.ts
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

describe('codegen e2e - native strategy fixed arrays', () => {
   const source_code = `\
import { Reflectable, ReflectProperty } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, str, f32, fixed_arr, arr, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class NestedComponent {
   id!: t<u32>;
   name!: t<str>;
}

@Reflectable()
export class ArraysComponent {
   @ReflectProperty({ use_deep_equality: true })
   vector!: t<[f32, f32, f32]>;
   
   tags!: t<fixed_arr<str, 2>>;
   nested_items!: t<[NestedComponent, NestedComponent]>;
   nested_array_of_arrays!: t<fixed_arr<u32[], 2>>;
}\
`;

   let GeneratedArraysComponent: any;
   let GeneratedNestedComponent: any;
   let component: any;
   let temp_src_dir: string;
   let temp_out_dir: string;

   before_each(async () => {
      temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
      temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-native-arrays-'));
      temp_dirs_to_clean.push(temp_out_dir);

      await fs.mkdir(temp_src_dir, { recursive: true });
      const temp_src_file = path.join(temp_src_dir, 'components.ts');
      await fs.writeFile(temp_src_file, source_code, 'utf-8');

      const compiled_file_path = path.join(temp_out_dir, 'components.js');
      const project_root = (await find_git_root(process.cwd())) || process.cwd();

      await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'native');

      const generated_module = await import(compiled_file_path);
      GeneratedArraysComponent = generated_module.ArraysComponent;
      GeneratedNestedComponent = generated_module.NestedComponent;
      component = new GeneratedArraysComponent();
   });

   after_each(async () => {
      // await fs.rm(temp_src_dir, { recursive: true, force: true });
   });

   it('should generate functional classes and handle all fixed array types as native arrays', () => {
      expect(component).to_be_defined('component instance check');

      component.vector[0] = 1.1;
      component.vector[1] = -2.2;
      component.vector[2] = 3.3;

      expect(component.vector[0]).to_be_close_to(1.1, 2, 'vector index 0 match');
      expect(component.vector[1]).to_be_close_to(-2.2, 2, 'vector index 1 match');
      expect(component.vector[2]).to_be_close_to(3.3, 2, 'vector index 2 match');
      expect(component.vector.map((v: number) => Number(v.toFixed(1)))).to_equal([1.1, -2.2, 3.3], 'vector content match');

      component.tags[0] = 'tag one';
      component.tags[1] = 'tag two';
      expect(component.tags[0]).to_be('tag one', 'tags index 0 match');
      expect(component.tags[1]).to_be('tag two', 'tags index 1 match');
      expect(component.tags).to_equal(['tag one', 'tag two'], 'tags content match');

      const source_item1 = new GeneratedNestedComponent();
      source_item1.id = 101;
      source_item1.name = 'alpha';

      component.nested_items[0] = source_item1;
      expect(component.nested_items[0].id).to_be(101, 'nested element id match');
      expect(component.nested_items[0].name).to_be('alpha', 'nested element name match');

      source_item1.id = 999;
      expect(component.nested_items[0].id).to_be(999, 'native strategy persistence: element should be same object');

      component.nested_array_of_arrays[0].push(10, 20);
      component.nested_array_of_arrays[1].push(30);
      expect(component.nested_array_of_arrays[0].length).to_be(2, 'nested inner array length');
      expect(component.nested_array_of_arrays[1].length).to_be(1, 'nested inner array 2 length');
      expect(component.nested_array_of_arrays[0][1]).to_be(20, 'nested inner array value check');
      expect(component.nested_array_of_arrays[1][0]).to_be(30, 'nested inner array 2 value check');
   });

   it('should support z_$hash and z_$equals for fixed arrays', () => {
      const a1 = new GeneratedArraysComponent();
      a1.vector = [1, 2, 3];

      const a2 = new GeneratedArraysComponent();
      a2.vector = [1, 2, 3];

      const a3 = new GeneratedArraysComponent();
      a3.vector = [3, 2, 1];

      expect(a1.z_$equals(a2)).to_be(true, 'identical fixed arrays equal');
      expect(a1.z_$hash()).to_be(a2.z_$hash(), 'identical fixed arrays same hash');

      expect(a1.z_$equals(a3)).to_be(false, 'order mismatch inequality');
      expect(a1.z_$hash()).not.to_be(a3.z_$hash(), 'order mismatch different hash');
   });
});