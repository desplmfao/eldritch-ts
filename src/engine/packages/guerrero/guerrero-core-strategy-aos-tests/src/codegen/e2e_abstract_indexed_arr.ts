'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/codegen/e2e_abstract_indexed_arr.ts
 */

import { describe, it, expect, after_all, before_each } from '@eldritch-engine/test/index';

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

   describe('codegen e2e - abstract_indexed_arr', () => {
      const source_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, f32, abstract_indexed_arr, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export abstract class Component {
}

@Reflectable()
export class Position extends Component {
   x!: t<f32>;
   y!: t<f32>;
}

@Reflectable()
export class Velocity extends Component {
   vx!: t<f32>;
   vy!: t<f32>;
}

@Reflectable()
export class ComponentStorage {
   arrays!: t<abstract_indexed_arr<Component[]>>;
}\
`;

      let GeneratedStorage: any;
      let allocator: IAllocator;
      let temp_src_dir: string;
      let temp_out_dir: string;

      before_each(async () => {
         temp_src_dir = path.join(import.meta.dir, '../../src/__generated__/indexed_test');
         temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-indexed-'));
         temp_dirs_to_clean.push(temp_out_dir);

         await fs.mkdir(temp_src_dir, { recursive: true });
         const temp_src_file = path.join(temp_src_dir, 'storage.ts');
         await fs.writeFile(temp_src_file, source_code, 'utf-8');

         const compiled_file_path = path.join(temp_out_dir, 'storage.js');
         const project_root = (await find_git_root(process.cwd())) || process.cwd();

         await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'aos');

         const generated_module = await import(compiled_file_path);
         GeneratedStorage = generated_module.ComponentStorage;

         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 128));
      });

      it('should correctly initialize the container and handle monomorphic access by index', () => {
         const ptr = allocator.allocate(GeneratedStorage.z_$schema.total_size, GeneratedStorage);
         const storage = new GeneratedStorage(allocator.buffer, ptr, allocator);

         expect(storage.arrays).to_be_defined('outer container initialized');

         const pos_array = storage.arrays.emplace(1);
         expect(pos_array).to_be_defined('Position array emplaced');

         pos_array.push({ x: 10.5, y: 20.5 });
         expect(pos_array.length).to_be(1);
         expect(pos_array.get(0).x).to_be_close_to(10.5, 2);

         const vel_array = storage.arrays.emplace(2);
         vel_array.push({ vx: 100, vy: -50 });
         expect(vel_array.get(0).vx).to_be(100);

         expect(storage.arrays.get(1).get(0).x).to_be_close_to(10.5, 2);
         expect((storage.arrays.get(2).get(0) as any).x).to_be_undefined('Velocity should not have Position properties');
      });

      it('should return undefined for out of bounds or invalid registry indices', () => {
         const ptr = allocator.allocate(GeneratedStorage.z_$schema.total_size, GeneratedStorage);
         const storage = new GeneratedStorage(allocator.buffer, ptr, allocator);

         expect(storage.arrays.get(0)).to_be_undefined('index 0 should be null/undefined');
         expect(storage.arrays.get(99)).to_be_undefined('out of bounds index should be undefined');
      });

      it('should properly free memory of all inner monomorphic arrays', () => {
         const ptr = allocator.allocate(GeneratedStorage.z_$schema.total_size, GeneratedStorage);
         const storage = new GeneratedStorage(allocator.buffer, ptr, allocator);

         const pos_array = storage.arrays.emplace(1);
         pos_array.push({ x: 1, y: 1 });

         const inner_elements_ptr = pos_array.z_$get_elements_buffer_ptr();
         expect(inner_elements_ptr).not.to_be(NULLPTR, 'inner array allocated elements');

         storage.free();

         /// #if IS_SAFETY_ENABLED
         expect(allocator.is_valid_memory_range(inner_elements_ptr, 1)).to_be(false, 'inner array elements should be freed');
         /// #endif
      });

      it('should support z_$copy_from for the entire indexed structure', () => {
         const ptr_src = allocator.allocate(GeneratedStorage.z_$schema.total_size, GeneratedStorage);
         const storage_src = new GeneratedStorage(allocator.buffer, ptr_src, allocator);

         storage_src.arrays.emplace(1).push({ x: 55, y: 66 });

         const ptr_dest = allocator.allocate(GeneratedStorage.z_$schema.total_size, GeneratedStorage);
         const storage_dest = new GeneratedStorage(allocator.buffer, ptr_dest, allocator);

         storage_dest.z_$copy_from(storage_src);

         expect(storage_dest.arrays.get(1)).to_be_defined();
         expect(storage_dest.arrays.get(1).get(0).x).to_be(55);
         expect(storage_dest.arrays.get(1).get(0).y).to_be(66);
      });
   });
}