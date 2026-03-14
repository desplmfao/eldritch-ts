'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/codegen/e2e_ref_abstract.ts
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

   describe('codegen e2e - abstract weak references (ref<Abstract>)', () => {
      const source_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, str, ref, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export abstract class BaseShape {
   id!: t<u32>;
}

@Reflectable()
export class Box extends BaseShape {
   size!: t<u32>;
}

@Reflectable()
export class Sphere extends BaseShape {
   radius!: t<u32>;
}

@Reflectable()
export class ShapeRefContainer {
   shape_ref!: t<ref<BaseShape>>;
}
`;

      let GeneratedContainer: any;
      let GeneratedBox: any;
      let GeneratedSphere: any;
      let allocator: IAllocator;
      let container: any;
      let temp_src_dir: string;
      let temp_out_dir: string;

      before_each(async () => {
         temp_src_dir = path.join(import.meta.dir, '../../src/__generated__/ref_abstract_test');
         temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-ref-abstract-'));
         temp_dirs_to_clean.push(temp_out_dir);

         await fs.mkdir(temp_src_dir, { recursive: true });
         const temp_src_file = path.join(temp_src_dir, 'components.ts');
         await fs.writeFile(temp_src_file, source_code, 'utf-8');

         const compiled_file_path = path.join(temp_out_dir, 'components.js');
         const project_root = (await find_git_root(process.cwd())) || process.cwd();

         await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'aos');

         const generated_module = await import(compiled_file_path);
         GeneratedContainer = generated_module.ShapeRefContainer;
         GeneratedBox = generated_module.Box;
         GeneratedSphere = generated_module.Sphere;

         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 16));
         const ptr = allocator.allocate(GeneratedContainer.z_$schema.total_size, GeneratedContainer);
         container = new GeneratedContainer(allocator.buffer, ptr, allocator);
      });

      it('should initialize with null reference', () => {
         expect(container.shape_ref).to_be_undefined();
         expect(container.shape_ref_ptr).to_be(NULLPTR);
      });

      it('should store a reference to a concrete Box and resolve it correctly', () => {
         const box = allocator.create(GeneratedBox) as any;

         box.id = 10;
         box.size = 50;

         container.shape_ref = box;

         const resolved = container.shape_ref;
         expect(resolved).to_be_defined();
         expect(resolved).to_be_instance_of(GeneratedBox);
         expect(resolved.id).to_be(10);
         expect(resolved.size).to_be(50);

         const prop = GeneratedContainer.z_$schema.properties[0];
         expect(prop.size).to_be(8, 'abstract ref should be 8 bytes (ptr + type_id)');
      });

      it('should store a reference to a concrete Sphere and resolve it correctly', () => {
         const sphere = allocator.create(GeneratedSphere) as any;

         sphere.id = 20;
         sphere.radius = 100;

         container.shape_ref = sphere;

         const resolved = container.shape_ref;
         expect(resolved).to_be_defined();
         expect(resolved).to_be_instance_of(GeneratedSphere);
         expect(resolved.id).to_be(20);
         expect(resolved.radius).to_be(100);
      });

      it('should handle swapping between types', () => {
         const box = allocator.create(GeneratedBox) as any;
         box.id = 1;

         const sphere = allocator.create(GeneratedSphere) as any;
         sphere.id = 2;

         container.shape_ref = box;
         expect(container.shape_ref).to_be_instance_of(GeneratedBox);
         expect(container.shape_ref.id).to_be(1);

         container.shape_ref = sphere;
         expect(container.shape_ref).to_be_instance_of(GeneratedSphere);
         expect(container.shape_ref.id).to_be(2);
      });

      it('should handle clearing the reference', () => {
         const box = allocator.create(GeneratedBox);
         container.shape_ref = box;
         expect(container.shape_ref).to_be_defined();

         container.shape_ref = undefined;
         expect(container.shape_ref).to_be_undefined();
         expect(container.shape_ref_ptr).to_be(NULLPTR);
      });

      it('should be a weak reference (freeing container does not free target)', () => {
         const box = allocator.create(GeneratedBox);
         container.shape_ref = box;

         const free_spy = spy_on(allocator, 'free');
         container.free();

         const free_calls = free_spy.mock.calls.map((c: any) => c[0]);
         expect(free_calls).not.to_contain(box.z_$byte_offset, 'box should not be freed');

         free_spy.mock_restore();
      });
   });
}