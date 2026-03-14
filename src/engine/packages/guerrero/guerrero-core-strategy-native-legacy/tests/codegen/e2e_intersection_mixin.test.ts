'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/tests/codegen/e2e_intersection_mixin.test.ts
 */

/*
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

describe('codegen e2e - native intersection mixins', () => {
   const source_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { f32, fixed_arr, t } from '@eldritch-engine/type-utils/guerrero/markers';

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

export type vec2 = (Vec2 & fixed_arr<f32, 2>) & { z_$guerrero: true };

@Reflectable()
export class PhysicsComponent {
   velocity!: t<vec2>;
   position!: t<vec2>;
}\
`;

   let GeneratedComponent: any;
   let component: any;
   let temp_src_dir: string;
   let temp_out_dir: string;

   before_each(async () => {
      temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
      temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-native-intersection-'));
      temp_dirs_to_clean.push(temp_out_dir);

      await fs.mkdir(temp_src_dir, { recursive: true });
      const temp_src_file = path.join(temp_src_dir, 'physics_native.ts');
      await fs.writeFile(temp_src_file, source_code, 'utf-8');

      const compiled_file_path = path.join(temp_out_dir, 'physics_native.js');
      const project_root = (await find_git_root(process.cwd())) || process.cwd();

      await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'native');

      const generated_module = await import(compiled_file_path);
      GeneratedComponent = generated_module.PhysicsComponent;

      component = new GeneratedComponent();
   });

   it('should generate a native object where properties are Arrays (from Layout)', () => {
      expect(Array.isArray(component.position)).to_be(true, 'position should be an array');
      expect(component.position.length).to_be(2, 'position should have length 2');

      component.position[0] = 10.5;
      component.position[1] = 20.5;

      expect(component.position[0]).to_be(10.5, 'index 0 read/write');
      expect(component.position[1]).to_be(20.5, 'index 1 read/write');
   });

   it('should mix in methods from the Logical class into the native Array', () => {
      component.velocity[0] = 2;
      component.velocity[1] = 4;

      component.velocity.scale(5);

      expect(component.velocity[0]).to_be(10, 'method execution modifies index 0');
      expect(component.velocity[1]).to_be(20, 'method execution modifies index 1');
   });

   it('should mix in accessors (getters/setters) from the Logical class', () => {
      component.position.x = 100;
      component.position.y = 200;

      expect(component.position[0]).to_be(100, 'setter x -> index 0');
      expect(component.position[1]).to_be(200, 'setter y -> index 1');

      expect(component.position.x).to_be(100, 'getter x -> index 0');
      expect(component.position.y).to_be(200, 'getter y -> index 1');
   });

   it('should allow interaction between two mixed-in native instances', () => {
      component.position.x = 10;
      component.position.y = 10;

      component.velocity.x = 5;
      component.velocity.y = 5;

      component.position.add(component.velocity);

      expect(component.position.x).to_be(15, 'vector addition result x');
      expect(component.position.y).to_be(15, 'vector addition result y');
   });

   it('should support deep equality and hashing', () => {
      const other_comp = new GeneratedComponent();

      component.position.x = 1;
      component.position.y = 2;

      other_comp.position.x = 1;
      other_comp.position.y = 2;

      expect(component.z_$equals(other_comp)).to_be(true, 'structs with identical mixed-in arrays should be equal');
      expect(component.z_$hash()).to_be(other_comp.z_$hash(), 'structs with identical mixed-in arrays should have same hash');

      other_comp.position.x = 9;
      expect(component.z_$equals(other_comp)).to_be(false, 'inequality check');
   });
});
*/