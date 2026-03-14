'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/tests/codegen/e2e_abstract_types.test.ts
 */

import { describe, it, expect, after_all, before_each } from '@eldritch-engine/test/index';

import { promises as fs } from 'node:fs';
import { default as path } from 'node:path';
import { default as os } from 'node:os';

import { base_config } from '@eldritch-engine/builder-core/index';
import { compile_single_file_for_test } from '@eldritch-engine/builder-core/compile_tests';
import { find_git_root } from '@eldritch-engine/utils/misc';

const temp_dirs_to_clean: string[] = [];

after_all(async () => {
   for (const dir of temp_dirs_to_clean) {
      try {
         // await fs.rm(dir, { recursive: true, force: true });
      } catch (e) {
         // ignore
      }
   }
});

describe('codegen e2e - native strategy abstract types & polymorphism', () => {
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
      temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-native-abstract-'));
      temp_dirs_to_clean.push(temp_out_dir);

      await fs.mkdir(temp_src_dir, { recursive: true });
      const temp_src_file = path.join(temp_src_dir, 'shapes.ts');
      await fs.writeFile(temp_src_file, source_code, 'utf-8');

      project_root = (await find_git_root(process.cwd())) || process.cwd();
   });

   let GeneratedBody: any;
   let GeneratedBox: any;
   let GeneratedSphere: any;

   it('should compile and handle polymorphic assignment correctly', async () => {
      const compiled_file_path = path.join(temp_out_dir, 'shapes_native.js');

      await compile_single_file_for_test(
         path.join(temp_src_dir, 'shapes.ts'),
         compiled_file_path,
         project_root,
         base_config,
         'native'
      );

      const mod = await import(compiled_file_path);
      GeneratedBody = mod.PhysicsBody;
      GeneratedBox = mod.Box;
      GeneratedSphere = mod.Sphere;

      const body = new GeneratedBody();

      expect(body.collider).to_be_undefined('collider should be undefined by default in native strategy');

      const box_src = new GeneratedBox();
      box_src.width = 10.5;

      body.collider = box_src;

      const retrieved_box = body.collider;
      expect(retrieved_box).to_be_instance_of(GeneratedBox, 'assigned property should be an instance of Box');
      expect(retrieved_box.width).to_be_close_to(10.5, 2, 'box width should be preserved');

      const sphere_src = new GeneratedSphere();
      sphere_src.radius = 5.5;

      body.collider = sphere_src;

      const retrieved_sphere = body.collider;
      expect(retrieved_sphere).to_be_instance_of(GeneratedSphere, 'assigned property should now be an instance of Sphere');
      expect(retrieved_sphere.radius).to_be_close_to(5.5, 2, 'sphere radius should be preserved');
      expect(retrieved_sphere).not.to_be_instance_of(GeneratedBox, 're-assigned property should not be a Box');
   });

   it('should support z_$hash and z_$equals for polymorphic properties', async () => {
      const compiled_file_path = path.join(temp_out_dir, 'shapes_native.js');
      await compile_single_file_for_test(path.join(temp_src_dir, 'shapes.ts'), compiled_file_path, project_root, base_config, 'native');
      const mod = await import(compiled_file_path);

      const b1 = new mod.PhysicsBody();
      const box1 = new mod.Box();
      box1.width = 10;
      b1.collider = box1;

      const b2 = new mod.PhysicsBody();
      const box2 = new mod.Box();
      box2.width = 10;
      b2.collider = box2;

      const b3 = new mod.PhysicsBody();
      const sphere = new mod.Sphere();
      sphere.radius = 10;
      b3.collider = sphere;

      expect(b1.z_$equals(b2)).to_be(true, 'identical polymorphic implementations equal');
      expect(b1.z_$hash()).to_be(b2.z_$hash(), 'identical polymorphic implementations same hash');

      expect(b1.z_$equals(b3)).to_be(false, 'different polymorphic implementations inequality');
   });
});