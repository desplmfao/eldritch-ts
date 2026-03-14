'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/codegen/e2e_dynamic_arrays.ts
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
            await fs.rm(dir, { recursive: true, force: true });
         } catch (e) {
            // ignore
         }
      }
   });

   describe('codegen e2e - dynamic arrays', () => {
      const source_code = `\
import { Reflectable, ReflectProperty } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, str, arr, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class NestedComponent {
   id!: t<u32>;
   name!: t<str>;
}

@Reflectable()
export class DynamicArraysComponent {
   @ReflectProperty({ use_deep_equality: true })
   layers!: t<u32[]>;

   tags!: t<arr<str>>;
   nested_items!: t<NestedComponent[]>;
   matrix!: t<u32[][]>;
}\
`;

      let GeneratedArraysComponent: any;
      let GeneratedNestedComponent: any;
      let allocator: IAllocator;
      let temp_allocator: IAllocator;
      let component: any;
      let temp_src_dir: string;
      let temp_out_dir: string;

      before_each(async () => {
         temp_src_dir = path.join(import.meta.dir, '../../src/__generated__/dynamic_array_test');
         temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-dyn-arrays-'));
         temp_dirs_to_clean.push(temp_out_dir);

         await fs.mkdir(temp_src_dir, { recursive: true });
         const temp_src_file = path.join(temp_src_dir, 'components.ts');
         await fs.writeFile(temp_src_file, source_code, 'utf-8');

         const compiled_file_path = path.join(temp_out_dir, 'components.js');
         const project_root = (await find_git_root(process.cwd())) || process.cwd();

         await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'aos');

         const generated_module = await import(compiled_file_path);
         GeneratedArraysComponent = generated_module.DynamicArraysComponent;
         GeneratedNestedComponent = generated_module.NestedComponent;

         allocator = new TlsfAllocator(new ArrayBuffer(16384));
         temp_allocator = new TlsfAllocator(new ArrayBuffer(16384));
         const ptr = allocator.allocate(GeneratedArraysComponent.z_$schema.total_size, GeneratedArraysComponent);
         component = new GeneratedArraysComponent(allocator.buffer, ptr, allocator);
      });

      it('should generate functional views and handle all dynamic array types', () => {
         expect(component).to_be_defined('component instance check');

         component.layers.push(10, 20);
         expect(component.layers.length).to_be(2, 'u32 array length after push');
         expect(component.layers.get(1)).to_be(20, 'u32 array element access');
         component.layers.push(30);
         expect([...component.layers]).to_equal([10, 20, 30], 'u32 array iterator check');
         expect(component.layers.pop()).to_be(30, 'u32 array pop return value');
         expect(component.layers.length).to_be(2, 'u32 array length after pop');

         component.tags.push('tag one', 'tag two');
         expect(component.tags.length).to_be(2, 'str array length');
         expect(component.tags.get(0)).to_be('tag one', 'str array element access');
         component.tags.set(1, 'updated tag');
         expect(component.tags.get(1)).to_be('updated tag', 'str array update');
         expect(component.tags.pop()).to_be('updated tag', 'str array pop');
         expect(component.tags.length).to_be(1, 'str array length after pop');

         const temp_buffer = new ArrayBuffer(GeneratedNestedComponent.z_$schema.total_size);
         const source_item1 = new GeneratedNestedComponent(temp_buffer, 0, temp_allocator);
         source_item1.id = 101;
         source_item1.name = 'alpha';
         component.nested_items.push(source_item1);

         const source_item2 = new GeneratedNestedComponent(temp_buffer, 0, temp_allocator);
         source_item2.id = 102;
         source_item2.name = 'beta';
         component.nested_items.push(source_item2);

         expect(component.nested_items.length).to_be(2, 'struct array length');
         expect(component.nested_items.get(0).id).to_be(101, 'struct array element 0 member check');
         expect(component.nested_items.get(1).name).to_be('beta', 'struct array element 1 member check');

         source_item1.id = 999;
         expect(component.nested_items.get(0).id).to_be(101, 'persistence check: struct array element should be a copy');

         component.nested_items.pop();
         expect(component.nested_items.length).to_be(1, 'struct array length after pop');

         component.matrix.push([1, 2]);
         component.matrix.push([3, 4, 5]);
         expect(component.matrix.length).to_be(2, '2d array outer length');
         expect(component.matrix.get(0).length).to_be(2, '2d array row 0 length');
         expect(component.matrix.get(1).get(2)).to_be(5, '2d array row 1 element');
         component.matrix.get(0).push(99);
         expect(component.matrix.get(0).get(2)).to_be(99, '2d array row 0 push result');
         expect([...component.matrix.get(0)]).to_equal([1, 2, 99], '2d array row 0 iterator');
      });

      it('should support emplace() pattern for get-or-create semantics', () => {
         const item1 = component.nested_items.emplace();
         item1.id = 1;
         item1.name = 'created';

         expect(component.nested_items.length).to_be(1, 'emplace() should push new element');
         expect(component.nested_items.get(0).id).to_be(1, 'emplaced element data check');

         const item2 = component.nested_items.emplace(2);
         item2.id = 3;
         item2.name = 'gap';

         expect(component.nested_items.length).to_be(3, 'emplace(index) should expand array length');
         expect(component.nested_items.get(2).id).to_be(3, 'emplaced element at index check');

         const gap_item = component.nested_items.get(1);
         expect(gap_item.id).to_be(0, 'gap element should be zero-initialized');
         expect(gap_item.name).to_be('', 'gap element dynamic string should be empty');

         const temp_buffer = new ArrayBuffer(GeneratedNestedComponent.z_$schema.total_size);
         const source = new GeneratedNestedComponent(temp_buffer, 0, temp_allocator);
         source.id = 99;
         source.name = 'copied';

         const item3 = component.nested_items.emplace(0);
         item3.z_$copy_from(source);
         expect(item3.id).to_be(99, 'emplace(index) should return view for modification');
         expect(component.nested_items.get(0).id).to_be(99, 'array element should be updated with copied data');

         const p1 = component.layers.emplace();
         expect(p1).to_be(0, 'primitive array emplace() should return default (0)');
         expect(component.layers.length).to_be(1);

         component.layers.set(0, 100);
         expect(component.layers.get(0)).to_be(100, 'primitive array set(index, value) should update');
      });

      it('free() should deallocate all dynamic sub-properties', () => {
         component.layers.push(1, 2);
         component.tags.push('a', 'b');

         const temp_buffer = new ArrayBuffer(GeneratedNestedComponent.z_$schema.total_size);
         const source_item = new GeneratedNestedComponent(temp_buffer, 0, temp_allocator);
         source_item.id = 1;
         source_item.name = 'nested';
         component.nested_items.push(source_item);

         component.matrix.push([10], [20, 30]);

         const free_spy = spy_on(allocator, 'free');
         component.free();

         expect(free_spy.mock.calls.length).to_be(15, 'expected recursive free calls for nested dynamic collections');
         free_spy.mock_restore();

         expect(component.layers.length).to_be(0, 'layers cleared after free');
         expect(component.tags.length).to_be(0, 'tags cleared after free');
         expect(component.nested_items.length).to_be(0, 'nested items cleared after free');
         expect(component.matrix.length).to_be(0, 'matrix cleared after free');
      });

      it('z_$copy_from() should perform a deep copy of all data', () => {
         const temp_buffer = new ArrayBuffer(GeneratedArraysComponent.z_$schema.total_size);
         const source_component = new GeneratedArraysComponent(temp_buffer, 0, allocator);

         const nested_temp_buffer = new ArrayBuffer(GeneratedNestedComponent.z_$schema.total_size);
         const nested_source = new GeneratedNestedComponent(nested_temp_buffer, 0, temp_allocator);
         nested_source.id = 123;
         nested_source.name = 'nested source';

         source_component.layers.push(1, 2, 3);
         source_component.tags.push('source tag');
         source_component.nested_items.push(nested_source);
         source_component.matrix.push([10, 20]);

         component.z_$copy_from(source_component);

         expect([...component.layers]).to_equal([1, 2, 3], 'deep copy: u32 array content');
         expect([...component.tags]).to_equal(['source tag'], 'deep copy: str array content');
         expect(component.nested_items.get(0).id).to_be(123, 'deep copy: struct array element member');
         expect(component.nested_items.get(0).name).to_be('nested source', 'deep copy: struct array element sub-dynamic');
         expect([...component.matrix.get(0)]).to_equal([10, 20], 'deep copy: 2d array content');

         source_component.layers.push(4);
         source_component.tags.set(0, 'modified tag');
         nested_source.name = 'modified nested';
         source_component.nested_items.get(0).name = 'also modified';
         source_component.matrix.get(0).push(30);

         expect([...component.layers]).to_equal([1, 2, 3], 'persistence check: u32 array');
         expect([...component.tags]).to_equal(['source tag'], 'persistence check: str array');
         expect(component.nested_items.get(0).name).to_be('nested source', 'persistence check: struct array element sub-dynamic');
         expect([...component.matrix.get(0)]).to_equal([10, 20], 'persistence check: 2d array');
      });

      it('should support deep equality checks', () => {
         const other_component = new GeneratedArraysComponent(
            new ArrayBuffer(GeneratedArraysComponent.z_$schema.total_size),
            0,
            allocator
         );

         component.layers.push(1, 2);
         other_component.layers.push(1, 2);

         expect(component.z_$equals(other_component)).to_be(true, 'should be equal');

         other_component.layers.push(3);
         expect(component.z_$equals(other_component)).to_be(false, 'should not be equal');
      });
   });
}