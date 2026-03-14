'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/codegen/e2e_intersection_mixin.ts
 */

import { describe, it, expect, after_all, before_each, after_each } from '@eldritch-engine/test/index';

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

   describe('codegen e2e - intersection mixins (math types)', () => {
      const vec2_code = `\
export class Vec2 {
   get x(): number {
      return this[0];
   }

   set x(v: number) {
      this[0] = v;
   }

   get y(): number {
      return this[1];
   }

   set y(v: number) {
      this[1] = v;
   }

   add(other: Vec2 | number[]): this {
      this[0] += other[0];
      this[1] += other[1];

      return this;
   }

   scale(s: number): this {
      this[0] *= s;
      this[1] *= s;

      return this;
   }

   [index: number]: number;
}
`;

      const source_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { f32, fixed_arr, t } from '@eldritch-engine/type-utils/guerrero/markers';

import { Vec2 } from './vec2';

export type vec2 = (Vec2 & fixed_arr<f32, 2>) & { z_$guerrero: true };

@Reflectable()
export class PhysicsComponent {
   velocity!: t<vec2>;
   position!: t<vec2>;
}\
`;

      let GeneratedComponent: any;
      let allocator: IAllocator;
      let component: any;
      let temp_src_dir: string;
      let temp_out_dir: string;

      before_each(async () => {
         temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
         temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-intersection-'));
         temp_dirs_to_clean.push(temp_out_dir);

         await fs.mkdir(temp_src_dir, { recursive: true });

         const temp_vec2_file = path.join(temp_src_dir, 'vec2.ts');
         const temp_src_file = path.join(temp_src_dir, 'physics.ts');

         await fs.writeFile(temp_vec2_file, vec2_code, 'utf-8');
         await fs.writeFile(temp_src_file, source_code, 'utf-8');

         const compiled_file_path = path.join(temp_out_dir, 'physics.js');
         const project_root = (await find_git_root(process.cwd())) || process.cwd();

         await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'aos');

         const generated_module = await import(compiled_file_path);
         GeneratedComponent = generated_module.PhysicsComponent;

         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 4));
         const ptr = allocator.allocate(GeneratedComponent.z_$schema.total_size, GeneratedComponent);
         component = new GeneratedComponent(allocator.buffer, ptr, allocator);
      });

      after_each(async () => {
         // await fs.rm(temp_src_dir, { recursive: true, force: true });
      });

      it('should generate a view that supports array index access (from Layout)', () => {
         expect(component.position).to_be_defined('view should be initialized');

         component.position[0] = 10;
         component.position[1] = 20;

         expect(component.position[0]).to_be(10, 'index 0 write/read');
         expect(component.position[1]).to_be(20, 'index 1 write/read');
         expect(component.position.length).to_be(2, 'length check');
      });

      it('should mix in methods from the Logical class', () => {
         component.velocity[0] = 1;
         component.velocity[1] = 2;

         component.velocity.scale(5);

         expect(component.velocity[0]).to_be(5, 'method execution: index 0');
         expect(component.velocity[1]).to_be(10, 'method execution: index 1');
      });

      it('should mix in accessors (getters/setters) from the Logical class', () => {
         component.position.x = 100;
         component.position.y = 200;

         expect(component.position[0]).to_be(100, 'setter x -> index 0');
         expect(component.position[1]).to_be(200, 'setter y -> index 1');

         expect(component.position.x).to_be(100, 'getter x');
         expect(component.position.y).to_be(200, 'getter y');
      });

      it('should allow interaction between two views using the mixed-in interface', () => {
         component.position.x = 10;
         component.position.y = 10;

         component.velocity.x = 5;
         component.velocity.y = 5;

         component.position.add(component.velocity);

         expect(component.position.x).to_be(15, 'vector addition result x');
         expect(component.position.y).to_be(15, 'vector addition result y');
         expect(component.velocity.x).to_be(5);
      });
   });
}