'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/codegen/e2e_fixed_arrays.ts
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
            //  await fs.rm(dir, { recursive: true, force: true });
         } catch (e) {
            // ignore
         }
      }
   });

   describe('codegen e2e - fixed arrays', () => {
      const source_code = `\
import { Reflectable, ReflectProperty } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, str, f32, fixed_arr, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class NestedComponent {
   id!: t<u32>;
   name!: t<str>;
}

@Reflectable()
export class ArraysComponent {
   vector!: t<[f32, f32, f32]>;

   @ReflectProperty({ use_deep_equality: true })
   tags!: t<fixed_arr<str, 2>>;

   nested_items!: t<[NestedComponent, NestedComponent]>;
   nested_array_of_arrays!: t<fixed_arr<u32[], 2>>;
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
         temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
         temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-arrays-'));
         temp_dirs_to_clean.push(temp_out_dir);

         await fs.mkdir(temp_src_dir, { recursive: true });
         const temp_src_file = path.join(temp_src_dir, 'components.ts');
         await fs.writeFile(temp_src_file, source_code, 'utf-8');

         const compiled_file_path = path.join(temp_out_dir, 'components.js');
         const project_root = (await find_git_root(process.cwd())) || process.cwd();

         await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'aos');

         const generated_module = await import(compiled_file_path);
         GeneratedArraysComponent = generated_module.ArraysComponent;
         GeneratedNestedComponent = generated_module.NestedComponent;

         allocator = new TlsfAllocator(new ArrayBuffer(16384));
         temp_allocator = new TlsfAllocator(new ArrayBuffer(16384));
         const ptr = allocator.allocate(GeneratedArraysComponent.z_$schema.total_size, GeneratedArraysComponent);
         component = new GeneratedArraysComponent(allocator.buffer, ptr, allocator);
      });

      after_each(async () => {
         // await fs.rm(temp_src_dir, { recursive: true, force: true });
      });

      it('should generate functional view classes and handle all fixed array types', () => {
         expect(component).to_be_defined('component instance created');

         component.vector.set(0, 1.1);
         component.vector.set(1, -2.2);
         component.vector.set(2, 3.3);

         expect(component.vector.get(0)).to_be_close_to(1.1, 2, 'vector x match');
         expect(component.vector.get(1)).to_be_close_to(-2.2, 2, 'vector y match');
         expect(component.vector.get(2)).to_be_close_to(3.3, 2, 'vector z match');
         expect([...component.vector].map(v => Number(v.toFixed(1)))).to_equal([1.1, -2.2, 3.3], 'vector iterator match');

         component.tags.set(0, 'tag one');
         component.tags.set(1, 'tag two');
         expect(component.tags.get(0)).to_be('tag one', 'tags element 0 match');
         expect(component.tags.get(1)).to_be('tag two', 'tags element 1 match');
         expect([...component.tags]).to_equal(['tag one', 'tag two'], 'tags iterator match');

         const temp_buffer = new ArrayBuffer(GeneratedNestedComponent.z_$schema.total_size);
         const source_item1 = new GeneratedNestedComponent(temp_buffer, 0, temp_allocator);
         source_item1.id = 101;
         source_item1.name = 'alpha';

         component.nested_items.set(0, source_item1);
         expect(component.nested_items.get(0).id).to_be(101, 'nested element id match');
         expect(component.nested_items.get(0).name).to_be('alpha', 'nested element name match');

         source_item1.id = 999;
         source_item1.name = 'changed';
         expect(component.nested_items.get(0).id).to_be(101, 'persistence check: element id');
         expect(component.nested_items.get(0).name).to_be('alpha', 'persistence check: element name');

         const source_item2 = new GeneratedNestedComponent(temp_buffer, 0, temp_allocator);
         source_item2.id = 102;
         source_item2.name = 'beta';
         component.nested_items.set(1, source_item2);

         expect(component.nested_items.get(1).id).to_be(102, 'nested element 1 id check');

         component.nested_array_of_arrays.get(0).push(10, 20);
         component.nested_array_of_arrays.get(1).push(30);
         expect(component.nested_array_of_arrays.get(0).length).to_be(2, 'nested collection 0 length');
         expect(component.nested_array_of_arrays.get(1).length).to_be(1, 'nested collection 1 length');
         expect(component.nested_array_of_arrays.get(0).get(1)).to_be(20, 'nested collection 0 element value');
         expect(component.nested_array_of_arrays.get(1).get(0)).to_be(30, 'nested collection 1 element value');
      });

      it('free() should deallocate all dynamic sub-properties', () => {
         component.tags.set(0, 'a long string to ensure allocation');
         component.tags.set(1, 'another long string');

         const temp_buffer = new ArrayBuffer(GeneratedNestedComponent.z_$schema.total_size);
         const source_item1 = new GeneratedNestedComponent(temp_buffer, 0, temp_allocator);
         source_item1.id = 1;
         source_item1.name = 'nested alpha';
         component.nested_items.set(0, source_item1);

         const source_item2 = new GeneratedNestedComponent(temp_buffer, 0, temp_allocator);
         source_item2.id = 2;
         source_item2.name = 'nested beta';
         component.nested_items.set(1, source_item2);

         component.nested_array_of_arrays.get(0).push(1, 2, 3);
         component.nested_array_of_arrays.get(1).push(4);

         const free_spy = spy_on(allocator, 'free');
         component.free();

         expect(free_spy.mock.calls.length).to_be(8, 'expected specific number of internal allocator.free calls for recursive cleanup');
         free_spy.mock_restore();
      });

      it('should support deep equality checks', () => {
         const other_component = new GeneratedArraysComponent(
            new ArrayBuffer(GeneratedArraysComponent.z_$schema.total_size),
            0,
            allocator
         );

         component.tags.set(0, 'foo');
         other_component.tags.set(0, 'foo');

         expect(component.z_$equals(other_component)).to_be(true, 'should be equal');

         other_component.tags.set(0, 'bar');
         expect(component.z_$equals(other_component)).to_be(false, 'should not be equal');
      });
   });
}