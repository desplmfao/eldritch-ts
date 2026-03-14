'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/codegen/e2e_dynamic_map.ts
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

   describe('codegen e2e - map', () => {
      const source_code = `\
import { Reflectable, ReflectProperty } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, u16, f64, str, map, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class NestedComponent {
   id!: t<u32>;
   name!: t<str>;
}

@Reflectable()
export class MapComponent {
   @ReflectProperty({ use_deep_equality: true })
   string_map!: t<map<str, str>>;

   primitive_map!: t<map<u32, f64>>;
   string_to_struct_map!: t<map<str, NestedComponent>>;
   primitive_to_string_map!: t<map<u16, str>>;
   inventory_by_category!: t<map<str, u32[]>>;
}\
`;

      let GeneratedMapComponent: any;
      let GeneratedNestedComponent: any;
      let allocator: IAllocator;
      let temp_allocator: IAllocator;
      let component: any;
      let temp_src_dir: string;
      let temp_out_dir: string;

      before_each(async () => {
         temp_src_dir = path.join(import.meta.dir, '../../src/__generated__/map_test');
         temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-map-'));
         temp_dirs_to_clean.push(temp_out_dir);

         await fs.mkdir(temp_src_dir, { recursive: true });
         const temp_src_file = path.join(temp_src_dir, 'components.ts');
         await fs.writeFile(temp_src_file, source_code, 'utf-8');

         const compiled_file_path = path.join(temp_out_dir, 'components.js');
         const project_root = (await find_git_root(process.cwd())) || process.cwd();

         await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'aos');

         const generated_module = await import(compiled_file_path);
         GeneratedMapComponent = generated_module.MapComponent;
         GeneratedNestedComponent = generated_module.NestedComponent;

         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 128));
         temp_allocator = new TlsfAllocator(new ArrayBuffer(1024 * 8));
         const ptr = allocator.allocate(GeneratedMapComponent.z_$schema.total_size, GeneratedMapComponent);
         component = new GeneratedMapComponent(allocator.buffer, ptr, allocator);
      });

      it('should generate functional views and handle all map types', () => {
         expect(component).to_be_defined('component instance check');

         component.string_map.set('key1', 'value1');
         component.string_map.set('key2', 'value2');
         expect(component.string_map.size).to_be(2, 'str-str map size');
         expect(component.string_map.get('key1')).to_be('value1', 'str-str map get');
         expect(component.string_map.has('key2')).to_be(true, 'str-str map has');
         component.string_map.delete('key1');
         expect(component.string_map.has('key1')).to_be(false, 'str-str map after delete');

         component.primitive_map.set(100, 1.23);
         component.primitive_map.set(200, 4.56);
         expect(component.primitive_map.size).to_be(2, 'u32-f64 map size');
         expect(component.primitive_map.get(200)).to_be_close_to(4.56, 2, 'u32-f64 map get');

         const nested_view = component.string_to_struct_map.emplace('nested1');
         nested_view.id = 101;
         nested_view.name = 'alpha';
         expect(component.string_to_struct_map.size).to_be(1, 'str-struct map size');
         const retrieved_nested = component.string_to_struct_map.get('nested1');
         expect(retrieved_nested.id).to_be(101, 'str-struct map element member check');
         expect(retrieved_nested.name).to_be('alpha', 'str-struct map element sub-dynamic');

         component.primitive_to_string_map.set(50, 'fifty');
         expect(component.primitive_to_string_map.get(50)).to_be('fifty', 'u16-str map get');

         component.inventory_by_category.set('potions', [10, 20]);
         expect(component.inventory_by_category.get('potions').length).to_be(2, 'str-arr map inner length');
         expect(component.inventory_by_category.get('potions').get(1)).to_be(20, 'str-arr map inner element');
         component.inventory_by_category.get('potions').push(30);
         expect([...component.inventory_by_category.get('potions')]).to_equal([10, 20, 30], 'str-arr map inner iterator');
      });

      it('free() should deallocate all dynamic sub-properties', () => {
         component.string_map.set('a', 'A');
         component.primitive_map.set(1, 1.1);
         const nested = component.string_to_struct_map.emplace('b');
         nested.name = 'B';
         component.primitive_to_string_map.set(2, 'C');
         component.inventory_by_category.set('items', [1, 2]);

         const free_spy = spy_on(allocator, 'free');
         component.free();

         expect(free_spy.mock.calls.length).to_be(13, 'expected specific count of free calls for complex map cleanup');

         free_spy.mock_restore();

         expect(component.string_map.size).to_be(0, 'string_map cleared');
         expect(component.primitive_map.size).to_be(0, 'primitive_map cleared');
         expect(component.string_to_struct_map.size).to_be(0, 'struct_map cleared');
         expect(component.primitive_to_string_map.size).to_be(0, 'prim-str_map cleared');
         expect(component.inventory_by_category.size).to_be(0, 'nested-arr_map cleared');
      });

      it('z_$copy_from() should perform a deep copy of all data', () => {
         const source_component = new GeneratedMapComponent(
            new ArrayBuffer(GeneratedMapComponent.z_$schema.total_size),
            0,
            allocator
         );

         source_component.string_map.set('src_key', 'src_val');
         source_component.primitive_map.set(99, 9.9);
         const nested = source_component.string_to_struct_map.emplace('src_nested');
         nested.id = 999;
         nested.name = 'src name';
         source_component.inventory_by_category.set('weapons', [1, 2, 3]);

         component.z_$copy_from(source_component);

         expect(component.string_map.get('src_key')).to_be('src_val', 'copy check: string_map');
         expect(component.primitive_map.get(99)).to_be(9.9, 'copy check: primitive_map');
         const copied_nested = component.string_to_struct_map.get('src_nested');
         expect(copied_nested.id).to_be(999, 'copy check: nested member');
         expect(copied_nested.name).to_be('src name', 'copy check: nested sub-dynamic');
         expect([...component.inventory_by_category.get('weapons')]).to_equal([1, 2, 3], 'copy check: nested array');

         source_component.string_map.set('src_key', 'modified');
         source_component.primitive_map.set(99, 8.8);
         nested.name = 'modified name';
         source_component.inventory_by_category.get('weapons').push(4);

         expect(component.string_map.get('src_key')).to_be('src_val', 'persistence check: string_map');
         expect(component.primitive_map.get(99)).to_be(9.9, 'persistence check: primitive_map');
         expect(component.string_to_struct_map.get('src_nested').name).to_be('src name', 'persistence check: nested sub-dynamic');
         expect([...component.inventory_by_category.get('weapons')]).to_equal([1, 2, 3], 'persistence check: nested array');
      });

      it('should support deep equality checks', () => {
         const other_component = new GeneratedMapComponent(
            new ArrayBuffer(GeneratedMapComponent.z_$schema.total_size),
            0,
            allocator
         );

         component.string_map.set('a', 'b');
         other_component.string_map.set('a', 'b');

         expect(component.z_$equals(other_component)).to_be(true, 'should be equal');

         other_component.string_map.set('a', 'c');
         expect(component.z_$equals(other_component)).to_be(false, 'should not be equal');
      });
   });
}