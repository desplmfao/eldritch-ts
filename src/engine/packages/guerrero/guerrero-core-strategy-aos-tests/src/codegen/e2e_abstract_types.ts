'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/codegen/e2e_abstract_types.ts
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
            // await fs.rm(dir, { recursive: true, force: true });
         } catch (e) {
            // ignore
         }
      }
   });

   describe('codegen e2e - abstract types & polymorphism', () => {
      const source_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import type { f32, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export abstract class Shape { }

@Reflectable()
export class Box extends Shape {
   width!: t<f32>;
}

@Reflectable()
export class Sphere extends Shape {
   radius!: t<f32>;
}

@Reflectable()
export class PhysicsBody {
   collider!: Shape;
}\
`;

      let temp_src_dir: string;
      let temp_out_dir: string;
      let project_root: string;

      before_each(async () => {
         temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
         temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-abstract-'));
         temp_dirs_to_clean.push(temp_out_dir);

         await fs.mkdir(temp_src_dir, { recursive: true });
         const temp_src_file = path.join(temp_src_dir, 'shapes.ts');
         await fs.writeFile(temp_src_file, source_code, 'utf-8');

         project_root = (await find_git_root(process.cwd())) || process.cwd();
      });

      let GeneratedBody: any;
      let GeneratedBox: any;
      let GeneratedSphere: any;
      let allocator: IAllocator;
      let temp_allocator: IAllocator;

      it('should compile and handle polymorphic assignment correctly', async () => {
         const compiled_file_path = path.join(temp_out_dir, 'shapes_aos.js');

         await compile_single_file_for_test(
            path.join(temp_src_dir, 'shapes.ts'),
            compiled_file_path,
            project_root,
            base_config,
            'aos'
         );

         const mod = await import(compiled_file_path);
         GeneratedBody = mod.PhysicsBody;
         GeneratedBox = mod.Box;
         GeneratedSphere = mod.Sphere;

         const buffer = new ArrayBuffer(16384);
         allocator = new TlsfAllocator(buffer);
         temp_allocator = new TlsfAllocator(new ArrayBuffer(16384));

         const body_ptr = allocator.allocate(GeneratedBody.z_$schema.total_size);
         expect(body_ptr).not.to_be(NULLPTR, 'allocation for body failed');

         const body = new GeneratedBody(
            buffer,
            body_ptr,
            allocator,
            //
            undefined,
            undefined,
            //
            false
         );

         expect(body.collider).to_be_undefined('collider should be null/undefined initially');

         const box_src = new GeneratedBox(
            temp_allocator.buffer,
            0,
            temp_allocator,
            //
            undefined,
            undefined,
            //
            false
         );

         box_src.width = 10.5;

         body.collider = box_src;

         const retrieved_box = body.collider;
         expect(retrieved_box).to_be_instance_of(GeneratedBox, 'reconstructed object should be a Box instance');
         expect(retrieved_box.width).to_be_close_to(10.5, 2, 'box width should be preserved');

         const sphere_src = new GeneratedSphere(
            temp_allocator.buffer,
            0,
            temp_allocator,
            //
            undefined,
            undefined,
            //
            false
         );

         sphere_src.radius = 5.5;

         body.collider = sphere_src;

         const retrieved_sphere = body.collider;
         expect(retrieved_sphere).to_be_instance_of(GeneratedSphere, 'reconstructed object should now be a Sphere instance');
         expect(retrieved_sphere.radius).to_be_close_to(5.5, 2, 'sphere radius should be preserved');
         expect(retrieved_sphere).not.to_be_instance_of(GeneratedBox, 'should no longer be identified as a Box');
      });
   });
}