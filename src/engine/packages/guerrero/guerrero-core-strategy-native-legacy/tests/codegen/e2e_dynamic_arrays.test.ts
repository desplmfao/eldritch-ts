'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/tests/codegen/e2e_dynamic_arrays.test.ts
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

describe('codegen e2e - native strategy dynamic arrays', () => {
   const source_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, str, arr, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class NestedComponent {
   id!: t<u32>;
   name!: t<str>;
}

@Reflectable()
export class DynamicArraysComponent {
   layers!: t<u32[]>;
   tags!: t<arr<str>>;
   nested_items!: t<NestedComponent[]>;
   matrix!: t<u32[][]>;
}\
`;

   let GeneratedArraysComponent: any;
   let GeneratedNestedComponent: any;
   let component: any;
   let temp_src_dir: string;
   let temp_out_dir: string;

   before_each(async () => {
      temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
      temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-native-dyn-arrays-'));
      temp_dirs_to_clean.push(temp_out_dir);

      await fs.mkdir(temp_src_dir, { recursive: true });
      const temp_src_file = path.join(temp_src_dir, 'components.ts');
      await fs.writeFile(temp_src_file, source_code, 'utf-8');

      const compiled_file_path = path.join(temp_out_dir, 'components.js');
      const project_root = (await find_git_root(process.cwd())) || process.cwd();

      await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'native');

      const generated_module = await import(compiled_file_path);
      GeneratedArraysComponent = generated_module.DynamicArraysComponent;
      GeneratedNestedComponent = generated_module.NestedComponent;
      component = new GeneratedArraysComponent();
   });

   after_each(async () => {
      // await fs.rm(temp_src_dir, { recursive: true, force: true });
   });

   it('should generate functional classes and handle all dynamic array types', () => {
      expect(component).to_be_defined('component instance check');

      component.layers.push(10, 20);
      expect(component.layers.length).to_be(2, 'u32 array length');
      expect(component.layers[1]).to_be(20, 'u32 array index lookup');
      component.layers.push(30);
      expect(component.layers).to_equal([10, 20, 30], 'u32 array content match');
      expect(component.layers.pop()).to_be(30, 'u32 array pop result');
      expect(component.layers.length).to_be(2, 'u32 array length after pop');

      component.tags.push('tag one', 'tag two');
      expect(component.tags.length).to_be(2, 'str array length');
      expect(component.tags[0]).to_be('tag one', 'str array index lookup');
      component.tags[1] = 'updated tag';
      expect(component.tags[1]).to_be('updated tag', 'str array update');
      expect(component.tags.pop()).to_be('updated tag', 'str array pop');
      expect(component.tags.length).to_be(1, 'str array length after pop');

      const source_item1 = new GeneratedNestedComponent();
      source_item1.id = 101;
      source_item1.name = 'alpha';
      component.nested_items.push(source_item1);

      const source_item2 = new GeneratedNestedComponent();
      source_item2.id = 102;
      source_item2.name = 'beta';
      component.nested_items.push(source_item2);

      expect(component.nested_items.length).to_be(2, 'struct array length');
      expect(component.nested_items[0].id).to_be(101, 'struct array member check');
      expect(component.nested_items[1].name).to_be('beta', 'struct array nested check');

      source_item1.id = 999;
      expect(component.nested_items[0].id).to_be(999, 'native strategy: object reference check (not a copy unless assigned via z_$copy_from)');

      component.nested_items.pop();
      expect(component.nested_items.length).to_be(1, 'struct array length after pop');

      component.matrix.push([1, 2]);
      component.matrix.push([3, 4, 5]);
      expect(component.matrix.length).to_be(2, 'matrix outer length');
      expect(component.matrix[0].length).to_be(2, 'matrix inner length');
      expect(component.matrix[1][2]).to_be(5, 'matrix inner value lookup');
      component.matrix[0].push(99);
      expect(component.matrix[0][2]).to_be(99, 'matrix inner mutation');
      expect(component.matrix[0]).to_equal([1, 2, 99], 'matrix inner content match');
   });

   it('should support emplace() pattern for get-or-create semantics', () => {
      const item1 = component.nested_items.emplace();
      item1.id = 1;
      item1.name = 'created';

      expect(component.nested_items.length).to_be(1, 'emplace() should push new element');
      expect(component.nested_items[0].id).to_be(1, 'emplaced element data check');
      expect(component.nested_items[0] instanceof GeneratedNestedComponent).to_be(true, 'element should be instance of GeneratedNestedComponent');

      const item2 = component.nested_items.emplace(2);
      item2.id = 3;
      item2.name = 'gap';

      expect(component.nested_items.length).to_be(3, 'emplace(index) should expand array length');
      expect(component.nested_items[2].id).to_be(3, 'emplaced element at index check');

      expect(component.nested_items[1]).to_be_undefined('gap element should be undefined in native sparse array');

      const source = new GeneratedNestedComponent();
      source.id = 99;
      source.name = 'copied';

      const item3 = component.nested_items.emplace(0, source);
      expect(item3.id).to_be(99, 'emplace(index, value) should update');
      expect(component.nested_items[0].id).to_be(99, 'array element should be updated with copied data');

      const p1 = component.layers.emplace();
      expect(p1).to_be(0, 'primitive array emplace() should return default (0)');
      expect(component.layers.length).to_be(1);

      component.layers.emplace(0, 100);
      expect(component.layers[0]).to_be(100, 'primitive array emplace(index, value) should update');
   });

   it('z_$copy_from() should perform a deep copy of all data', () => {
      const source_component = new GeneratedArraysComponent();
      const nested_source = new GeneratedNestedComponent();
      nested_source.id = 123;
      nested_source.name = 'nested source';

      source_component.layers.push(1, 2, 3);
      source_component.tags.push('source tag');
      source_component.nested_items.push(nested_source);
      source_component.matrix.push([10, 20]);

      component.z_$copy_from(source_component);

      expect(component.layers).to_equal([1, 2, 3], 'deep copy: u32 array');
      expect(component.tags).to_equal(['source tag'], 'deep copy: str array');
      expect(component.nested_items[0].id).to_be(123, 'deep copy: nested id');
      expect(component.nested_items[0].name).to_be('nested source', 'deep copy: nested name');
      expect(component.matrix[0]).to_equal([10, 20], 'deep copy: matrix row');

      source_component.layers.push(4);
      source_component.tags[0] = 'modified tag';
      nested_source.name = 'modified nested';
      source_component.nested_items[0].name = 'also modified';
      source_component.matrix[0].push(30);

      expect(component.layers).to_equal([1, 2, 3], 'persistence check: u32 array');
      expect(component.tags).to_equal(['source tag'], 'persistence check: str array');
      expect(component.nested_items[0].name).to_be('nested source', 'persistence check: nested name');
      expect(component.matrix[0]).to_equal([10, 20], 'persistence check: matrix');
   });

   it('should support z_$hash and z_$equals for dynamic arrays', () => {
      const a1 = new GeneratedArraysComponent();
      a1.layers.push(1, 2);

      const a2 = new GeneratedArraysComponent();
      a2.layers.push(1, 2);

      const a3 = new GeneratedArraysComponent();
      a3.layers.push(2, 1); // different order

      expect(a1.z_$equals(a2)).to_be(true, 'identical arrays equal');
      expect(a1.z_$hash()).to_be(a2.z_$hash(), 'identical arrays same hash');

      expect(a1.z_$equals(a3)).to_be(false, 'order difference inequality');
      expect(a1.z_$hash()).not.to_be(a3.z_$hash(), 'order difference different hash');
   });
});