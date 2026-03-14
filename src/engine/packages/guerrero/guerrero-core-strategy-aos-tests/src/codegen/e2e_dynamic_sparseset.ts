'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/codegen/e2e_dynamic_sparseset.ts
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

   describe('codegen e2e - sparseset', () => {
      const source_code = `\
import { Reflectable, ReflectProperty } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, sparseset, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class SparseSetComponent {
   id!: t<u32>;
   
   @ReflectProperty({ use_deep_equality: true })
   entities!: t<sparseset>;
}\
`;

      let GeneratedSparseSetComponent: any;
      let allocator: IAllocator;
      let component: any;
      let temp_src_dir: string;
      let temp_out_dir: string;

      before_each(async () => {
         temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
         temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-sparseset-'));
         temp_dirs_to_clean.push(temp_out_dir);

         await fs.mkdir(temp_src_dir, { recursive: true });
         const temp_src_file = path.join(temp_src_dir, 'components.ts');
         await fs.writeFile(temp_src_file, source_code, 'utf-8');

         const compiled_file_path = path.join(temp_out_dir, 'components.js');
         const project_root = (await find_git_root(process.cwd())) || process.cwd();

         await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'aos');

         const generated_module = await import(compiled_file_path);
         GeneratedSparseSetComponent = generated_module.SparseSetComponent;

         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 128));
         const ptr = allocator.allocate(GeneratedSparseSetComponent.z_$schema.total_size, GeneratedSparseSetComponent);
         component = new GeneratedSparseSetComponent(allocator.buffer, ptr, allocator);
      });

      after_each(async () => {
         // await fs.rm(temp_src_dir, { recursive: true, force: true });
      });

      it('should generate a functional view and handle basic sparseset operations', () => {
         expect(component).to_be_defined('component instance check');
         component.id = 1;

         expect(component.entities.size).to_be(0, 'initial size should be 0');

         component.entities.add(10);
         component.entities.add(20);
         component.entities.add(5);

         expect(component.entities.size).to_be(3, 'size after adding 3 items');
         expect(component.entities.has(10)).to_be(true, 'inclusion check for 10');
         expect(component.entities.has(20)).to_be(true, 'inclusion check for 20');
         expect(component.entities.has(5)).to_be(true, 'inclusion check for 5');
         expect(component.entities.has(99)).to_be(false, 'exclusion check for 99');

         const elements = [...component.entities].sort((a, b) => a - b);
         expect(elements).to_equal([5, 10, 20], 'iterator and ordering check');

         component.entities.delete(10);
         expect(component.entities.size).to_be(2, 'size after delete');
         expect(component.entities.has(10)).to_be(false, 'check after delete');

         component.entities.clear();
         expect(component.entities.size).to_be(0, 'size after clear');
      });

      it('free() should deallocate all dynamic sub-properties', () => {
         component.entities.add(1);
         component.entities.add(100);

         const free_spy = spy_on(allocator, 'free');
         component.free();

         expect(free_spy.mock.calls.length).to_be(5, 'expected exactly 5 calls to free for a sparseset with 2 entities (ctrl + 2 arrays + 2 resizes)');
         free_spy.mock_restore();

         expect(component.entities.size).to_be(0, 'set should be cleared after free');
      });

      it('z_$copy_from() should perform a deep copy of all data', () => {
         const temp_buffer = new ArrayBuffer(GeneratedSparseSetComponent.z_$schema.total_size);
         const source_component = new GeneratedSparseSetComponent(temp_buffer, 0, allocator);
         source_component.entities.add(11);
         source_component.entities.add(22);

         component.z_$copy_from(source_component);
         expect(component.entities.size).to_be(2, 'copy check: size');
         expect(component.entities.has(11)).to_be(true, 'copy check: element 11');
         expect(component.entities.has(22)).to_be(true, 'copy check: element 22');

         source_component.entities.add(33);

         expect(component.entities.size).to_be(2, 'persistence check: destination set should not reflect source changes');
         expect(component.entities.has(33)).to_be(false, 'persistence check: new source element check');
      });

      it('should support deep equality checks', () => {
         const other_component = new GeneratedSparseSetComponent(
            new ArrayBuffer(GeneratedSparseSetComponent.z_$schema.total_size),
            0,
            allocator
         );

         component.entities.add(10);
         other_component.entities.add(10);

         expect(component.z_$equals(other_component)).to_be(true, 'should be equal');

         other_component.entities.add(20);
         expect(component.z_$equals(other_component)).to_be(false, 'should not be equal');
      });
   });
}