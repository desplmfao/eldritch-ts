'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/codegen/e2e_dynamic_blob.ts
 */

import { describe, it, expect, after_all, before_each } from '@eldritch-engine/test/index';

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

   describe('codegen e2e - blob', () => {
      const source_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, blob, u32, f32 } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class AosBlobComponent {
   indices!: t<blob<u32>>;
   floats!: t<blob<f32>>;
}\
`;

      let GeneratedComponent: any;
      let allocator: IAllocator;
      let component: any;
      let temp_src_dir: string;
      let temp_out_dir: string;

      before_each(async () => {
         temp_src_dir = path.join(import.meta.dir, '../../src/__generated__/blob_test');
         temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-aos-blob-gen-'));
         temp_dirs_to_clean.push(temp_out_dir);

         await fs.mkdir(temp_src_dir, { recursive: true });
         const temp_src_file = path.join(temp_src_dir, 'component.ts');
         await fs.writeFile(temp_src_file, source_code, 'utf-8');

         const compiled_file_path = path.join(temp_out_dir, 'component.js');
         const project_root = (await find_git_root(process.cwd())) || process.cwd();

         await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'aos');

         const generated_module = await import(compiled_file_path);
         GeneratedComponent = generated_module.AosBlobComponent;

         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 16));
         const ptr = allocator.allocate(GeneratedComponent.z_$schema.total_size, GeneratedComponent);
         component = new GeneratedComponent(allocator.buffer, ptr, allocator);
      });

      it('should initialize and return correct TypedArray views from heap', () => {
         expect(component.indices.bytes).to_be_instance_of(Uint32Array);
         expect(component.indices.length).to_be(0);

         expect(component.floats.bytes).to_be_instance_of(Float32Array);
         expect(component.floats.length).to_be(0);
      });

      it('should write and read multi-byte data to/from the allocator heap', () => {
         const data = new Uint32Array([100, 200, 300]);
         component.indices.bytes = data;

         expect(component.indices.bytes).to_be_instance_of(Uint32Array);
         expect(component.indices.length).to_be(3);
         expect(component.indices.get(1)).to_be(200);
         expect(component.indices.bytes.byteLength).to_be(12);

         const ptr = component.indices_ptr;
         expect(ptr).not.to_be(0);

         const heap_view = new DataView(allocator.buffer);
         expect(heap_view.getUint32(ptr, true)).to_be(12, 'heap header should store byte length');
      });

      it('should handle floating point data integrity in blobs', () => {
         const data = new Float32Array([0.1, 0.2, 0.3]);
         component.floats.bytes = data;

         expect(component.floats.bytes).to_be_instance_of(Float32Array);
         expect(component.floats.get(0)).to_be_close_to(0.1, 5);
         expect(component.floats.get(2)).to_be_close_to(0.3, 5);
      });

      it('free() should release heap memory for all typed blobs', () => {
         component.indices.bytes = new Uint32Array([1]);
         component.floats.bytes = new Float32Array([1.0]);

         const ptr1 = component.indices_ptr;
         const ptr2 = component.floats_ptr;

         component.free();

         expect(component.indices.length).to_be(0);
         /// #if IS_SAFETY_ENABLED
         expect(allocator.is_valid_memory_range(ptr1, 1)).to_be(false);
         expect(allocator.is_valid_memory_range(ptr2, 1)).to_be(false);
         /// #endif
      });
   });
}