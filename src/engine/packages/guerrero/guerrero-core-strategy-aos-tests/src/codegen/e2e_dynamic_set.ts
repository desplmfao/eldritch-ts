'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/codegen/e2e_dynamic_set.ts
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

   describe('codegen e2e - set', () => {
      const source_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, str, set, f32, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class NestedComponent {
   id!: t<u32>;
   name!: t<str>;
}

@Reflectable()
export class SetComponent {
   ids!: t<set<u32>>;
   tags!: t<set<str>>;
   nested_items!: t<set<NestedComponent>>;
   coordinates_seen!: t<set<[f32, f32]>>;
}\
`;

      let GeneratedSetComponent: any;
      let GeneratedNestedComponent: any;
      let allocator: IAllocator;
      let temp_allocator: IAllocator;
      let component: any;
      let temp_src_dir: string;
      let temp_out_dir: string;

      before_each(async () => {
         temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
         temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-set-'));
         temp_dirs_to_clean.push(temp_out_dir);

         await fs.mkdir(temp_src_dir, { recursive: true });
         const temp_src_file = path.join(temp_src_dir, 'components.ts');
         await fs.writeFile(temp_src_file, source_code, 'utf-8');

         const compiled_file_path = path.join(temp_out_dir, 'components.js');
         const project_root = (await find_git_root(process.cwd())) || process.cwd();

         await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'aos');

         const generated_module = await import(compiled_file_path);
         GeneratedSetComponent = generated_module.SetComponent;
         GeneratedNestedComponent = generated_module.NestedComponent;

         allocator = new TlsfAllocator(new ArrayBuffer(16384));
         temp_allocator = new TlsfAllocator(new ArrayBuffer(16384));
         const ptr = allocator.allocate(GeneratedSetComponent.z_$schema.total_size, GeneratedSetComponent);
         component = new GeneratedSetComponent(allocator.buffer, ptr, allocator);
      });

      after_each(async () => {
         // await fs.rm(temp_src_dir, { recursive: true, force: true });
      });

      it('should generate functional views and handle all set types', () => {
         expect(component).to_be_defined('component instance check');

         component.ids.add(100);
         component.ids.add(200);
         component.ids.add(100);
         expect(component.ids.size).to_be(2, 'primitive set size check (no duplicates)');
         expect(component.ids.has(100)).to_be(true, 'primitive set inclusion check');
         expect(component.ids.delete(100)).to_be(true, 'primitive set delete result');
         expect(component.ids.has(100)).to_be(false, 'primitive set exclusion check after delete');
         expect([...component.ids]).to_equal([200], 'primitive set iterator check');

         component.tags.add('tag one');
         component.tags.add('tag two');
         expect(component.tags.size).to_be(2, 'str set size');
         expect(component.tags.has('tag one')).to_be(true, 'str set inclusion check');
         expect([...component.tags].sort()).to_equal(['tag one', 'tag two'].sort(), 'str set iterator check');

         const temp_buffer = new ArrayBuffer(GeneratedNestedComponent.z_$schema.total_size);
         const source_item1 = new GeneratedNestedComponent(temp_buffer, 0, temp_allocator);
         source_item1.id = 101;
         source_item1.name = 'alpha';
         component.nested_items.add(source_item1);

         expect(component.nested_items.size).to_be(1, 'struct set size');

         const source_item_identical = new GeneratedNestedComponent(temp_buffer, 0, temp_allocator);
         source_item_identical.id = 101;
         source_item_identical.name = 'alpha';
         expect(component.nested_items.has(source_item_identical)).to_be(true, 'struct set value equality check (z_$equals)');

         const source_item_different = new GeneratedNestedComponent(temp_buffer, 0, temp_allocator);
         source_item_different.id = 102;
         source_item_different.name = 'beta';
         expect(component.nested_items.has(source_item_different)).to_be(false, 'struct set inequality check');

         const retrieved = [...component.nested_items][0];
         expect(retrieved.id).to_be(101, 'struct set element member check');
         expect(retrieved.name).to_be('alpha', 'struct set element sub-dynamic check');

         component.coordinates_seen.add([10, 20]);
         component.coordinates_seen.add([30.5, 40.5]);
         expect(component.coordinates_seen.size).to_be(2, 'fixed array set size');
         expect(component.coordinates_seen.has([10, 20])).to_be(true, 'fixed array set inclusion (tuple equality)');
         expect(component.coordinates_seen.has([99, 99])).to_be(false, 'fixed array set exclusion');

         const coords = [...component.coordinates_seen].map(c => [...c]);
         expect(coords).to_include_all_members([[10, 20], [30.5, 40.5]], 'fixed array set iterator content');

         expect(component.coordinates_seen.delete([30.5, 40.5])).to_be(true, 'fixed array set delete result');
         expect(component.coordinates_seen.size).to_be(1, 'fixed array set size after delete');
         expect(component.coordinates_seen.has([30.5, 40.5])).to_be(false, 'fixed array set check after delete');
         expect(component.coordinates_seen.has([10, 20])).to_be(true, 'fixed array set persistence check');
      });

      it('free() should deallocate all dynamic sub-properties', () => {
         component.ids.add(1).add(2);
         component.tags.add('a').add('b');

         const temp_buffer = new ArrayBuffer(GeneratedNestedComponent.z_$schema.total_size);
         const source_item = new GeneratedNestedComponent(temp_buffer, 0, temp_allocator);
         source_item.id = 1;
         source_item.name = 'nested';
         component.nested_items.add(source_item);

         component.coordinates_seen.add([1, 2]);

         const free_spy = spy_on(allocator, 'free');
         component.free();

         expect(free_spy.mock.calls.length).to_be(7, 'expected recursive free calls for nested dynamic sets');
         free_spy.mock_restore();

         expect(component.ids.size).to_be(0, 'ids set cleared');
         expect(component.tags.size).to_be(0, 'tags set cleared');
         expect(component.nested_items.size).to_be(0, 'struct set cleared');
         expect(component.coordinates_seen.size).to_be(0, 'fixed array set cleared');
      });

      it('z_$copy_from() should perform a deep copy of all data', () => {
         const temp_buffer = new ArrayBuffer(GeneratedSetComponent.z_$schema.total_size);
         const source_component = new GeneratedSetComponent(temp_buffer, 0, allocator);

         const nested_temp_buffer = new ArrayBuffer(GeneratedNestedComponent.z_$schema.total_size);
         const nested_source = new GeneratedNestedComponent(nested_temp_buffer, 0, temp_allocator);
         nested_source.id = 123;
         nested_source.name = 'nested source';

         source_component.ids.add(1);
         source_component.tags.add('source tag');
         source_component.nested_items.add(nested_source);
         source_component.coordinates_seen.add([5, 6]);

         component.z_$copy_from(source_component);

         expect(component.ids.has(1)).to_be(true, 'copy check: ids');
         expect(component.tags.has('source tag')).to_be(true, 'copy check: tags');
         const retrieved_nested = [...component.nested_items][0];
         expect(retrieved_nested.id).to_be(123, 'copy check: nested member');
         expect(retrieved_nested.name).to_be('nested source', 'copy check: nested sub-dynamic');
         expect(component.coordinates_seen.has([5, 6])).to_be(true, 'copy check: fixed array');

         source_component.ids.add(2);
         source_component.tags.add('modified');
         nested_source.name = 'modified nested';
         [...source_component.nested_items][0].name = 'also modified';
         source_component.coordinates_seen.add([7, 8]);

         expect(component.ids.has(2)).to_be(false, 'persistence check: ids');
         expect(component.tags.has('modified')).to_be(false, 'persistence check: tags');
         expect([...component.nested_items][0].name).to_be('nested source', 'persistence check: nested sub-dynamic');
         expect(component.coordinates_seen.has([7, 8])).to_be(false, 'persistence check: fixed array');
      });
   });
}