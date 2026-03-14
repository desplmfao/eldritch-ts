'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/codegen/e2e_ref.ts
 */

import { describe, it, expect, after_all, before_each, spy_on } from '@eldritch-engine/test/index';

import { promises as fs } from 'node:fs';
import { default as path } from 'node:path';
import { default as os } from 'node:os';

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { NULLPTR } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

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

   describe('codegen e2e - weak references (ref<T>)', () => {
      const source_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, str, ref, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class TargetData {
   id!: t<u32>;
   name!: t<str>;
}

@Reflectable()
export class RefContainer {
   ptr!: t<ref<TargetData>>;
   ptr_list!: t<ref<TargetData>[]>;
}
`;

      let GeneratedContainer: any;
      let GeneratedTarget: any;
      let allocator: IAllocator;
      let container: any;
      let temp_src_dir: string;
      let temp_out_dir: string;

      before_each(async () => {
         temp_src_dir = path.join(import.meta.dir, '../../src/__generated__/ref_test');
         temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-ref-'));
         temp_dirs_to_clean.push(temp_out_dir);

         await fs.mkdir(temp_src_dir, { recursive: true });
         const temp_src_file = path.join(temp_src_dir, 'components.ts');
         await fs.writeFile(temp_src_file, source_code, 'utf-8');

         const compiled_file_path = path.join(temp_out_dir, 'components.js');
         const project_root = (await find_git_root(process.cwd())) || process.cwd();

         await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'aos');

         const generated_module = await import(compiled_file_path);
         GeneratedContainer = generated_module.RefContainer;
         GeneratedTarget = generated_module.TargetData;

         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 16));
         const ptr = allocator.allocate(GeneratedContainer.z_$schema.total_size, GeneratedContainer);
         container = new GeneratedContainer(allocator.buffer, ptr, allocator);
      });

      it('should initialize with null pointers', () => {
         expect(container.ptr).to_be_undefined('required ref should return undefined if null');
         expect(container.ptr_ptr).to_be(NULLPTR, 'raw pointer should be 0');
         expect(container.ptr_list.length).to_be(0, 'ref list should be empty');
      });

      it('should correctly store and retrieve a reference to another struct', () => {
         const target = allocator.create(GeneratedTarget) as any;

         target.id = 123;
         target.name = 'external';

         container.ptr = target;

         expect(container.ptr).to_be_defined();
         expect(container.ptr.id).to_be(123, 'dereferenced id check');
         expect(container.ptr.name).to_be('external', 'dereferenced dynamic data check');
         expect(container.ptr_ptr).to_be(target.z_$byte_offset, 'raw pointer should match target offset');
      });

      it('should handle collections of references (ref<T>[])', () => {
         const t1 = allocator.create(GeneratedTarget) as any;
         t1.id = 1;
         const t2 = allocator.create(GeneratedTarget) as any;
         t2.id = 2;

         container.ptr_list.push(t1);
         container.ptr_list.push(t2);

         expect(container.ptr_list.length).to_be(2);

         const target_view_1 = container.ptr_list.get(0);
         expect(target_view_1.id).to_be(1, 'first ref in list points to t1');

         const target_view_2 = container.ptr_list.get(1);
         expect(target_view_2.id).to_be(2, 'second ref in list points to t2');

         container.ptr_list.set(0, t2);
         expect(container.ptr_list.get(0).id).to_be(2, 'reference updated to point to t2');
      });

      it('should allow setting a reference via raw numeric address', () => {
         const target = allocator.create(GeneratedTarget) as any;
         target.id = 999;

         container.ptr = target.z_$byte_offset;

         expect(container.ptr).to_be_defined();
         expect(container.ptr.id).to_be(999);
      });

      it('should handle clearing references via null/undefined', () => {
         const target = allocator.create(GeneratedTarget);
         container.ptr = target;
         expect(container.ptr).to_be_defined();

         container.ptr = null;
         expect(container.ptr).to_be_undefined('should return undefined after null set');
         expect(container.ptr_ptr).to_be(NULLPTR, 'memory should hold 0');
      });

      it('should be a weak reference (freeing container does not free target)', () => {
         const target = allocator.create(GeneratedTarget) as any;
         target.name = 'important';
         const str_ptr = target.name_ptr;

         container.ptr = target;

         const free_spy = spy_on(allocator, 'free');

         container.free();

         const free_calls = free_spy.mock.calls.map(c => c[0]);
         expect(free_calls).not.to_contain(target.z_$byte_offset);
         expect(free_calls).not.to_contain(str_ptr);

         free_spy.mock_restore();

         expect(target.name).to_be('important');
      });

      it('should allow multiple containers to point to the same target', () => {
         const target = allocator.create(GeneratedTarget) as any;
         target.id = 1;

         const other_ptr = allocator.allocate(GeneratedContainer.z_$schema.total_size, GeneratedContainer);
         const other_container = new GeneratedContainer(allocator.buffer, other_ptr, allocator);

         container.ptr = target;
         other_container.ptr = target;

         expect(container.ptr.id).to_be(1);
         expect(other_container.ptr.id).to_be(1);

         target.id = 2;
         expect(container.ptr.id).to_be(2, 'all references should see the updated value');
         expect(other_container.ptr.id).to_be(2);
      });
   });
}