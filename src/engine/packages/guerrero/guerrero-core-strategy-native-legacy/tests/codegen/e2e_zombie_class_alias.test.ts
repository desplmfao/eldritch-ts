'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/tests/codegen/e2e_zombie_class_alias.test.ts
 */

import { describe, it, expect, after_all, before_each, after_each } from '@eldritch-engine/test/index';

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

describe('codegen e2e - native strategy class aliasing', () => {
   const source_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { f32, t } from '@eldritch-engine/type-utils/guerrero/markers';

// mode: substitute (default)
// this is the zombie class. it is an alias for the internal fixed_arr<f32, 2> view
// for native strategy, fixed_arr<T, N> is mapped to a generated Array subclass
@Reflectable({ alias_for: 'fixed_arr<f32, 2>' })
export class SubstituteVec2 {
}

// mode: extend
@Reflectable({ alias_for: 'fixed_arr<f32, 3>', alias_mode: 'extend' })
export class ExtendVec3 {
   get length(): 3 {
      return 3;
   }
   
   get x(): t<f32> {
      return this[0];
   }

   set x(v: t<f32>) {
      this[0] = v;
   }
}
export interface ExtendVec3 {
   [n: number]: t<f32>;
}

@Reflectable()
export class Transform {
   position!: SubstituteVec2;
   rotation!: ExtendVec3;
}
`;

   let GeneratedTransform: any;
   let GeneratedSubstituteVec2: any;
   let GeneratedExtendVec3: any;
   let component: any;
   let temp_src_dir: string;
   let temp_out_dir: string;
   let compiled_file_path: string;

   before_each(async () => {
      temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
      temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-native-alias-'));
      temp_dirs_to_clean.push(temp_out_dir);

      await fs.mkdir(temp_src_dir, { recursive: true });
      const temp_src_file = path.join(temp_src_dir, 'components.ts');
      await fs.writeFile(temp_src_file, source_code, 'utf-8');

      compiled_file_path = path.join(temp_out_dir, 'components.js');
      const project_root = (await find_git_root(process.cwd())) || process.cwd();

      await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'native');

      const generated_module = await import(compiled_file_path);
      GeneratedTransform = generated_module.Transform;
      GeneratedSubstituteVec2 = generated_module.SubstituteVec2;
      GeneratedExtendVec3 = generated_module.ExtendVec3;
      component = new GeneratedTransform();
   });

   after_each(async () => {
      // await fs.rm(temp_src_dir, { recursive: true, force: true });
   });

   it('should correctly handle alias_mode: "substitute"', async () => {
      expect(Array.isArray(component.position)).to_be(true, 'substituted property should be an Array');
      expect(component.position.length).to_be(2, 'substituted array length check');
      expect(component.position[0]).to_be(0, 'substituted array default element 0');
      expect(component.position[1]).to_be(0, 'substituted array default element 1');

      component.position[0] = 1.1;
      component.position[1] = -2.2;

      expect(component.position[0]).to_be_close_to(1.1, 2, 'substituted element 0 value check');
      expect(component.position[1]).to_be_close_to(-2.2, 2, 'substituted element 1 value check');

      expect(component.position).to_be_instance_of(GeneratedSubstituteVec2, 'substituted instance check');
   });

   it('should correctly handle alias_mode: "extend"', async () => {
      expect(component.rotation).to_be_defined('extended property exists');
      expect(Array.isArray(component.rotation)).to_be(true, 'extended property should be an Array');
      expect(component.rotation.length).to_be(3, 'extended array length check');

      component.rotation[0] = 10;

      expect(component.rotation.x).to_be(10, 'manual getter (x) lookup');
      component.rotation.x = 20;
      expect(component.rotation[0]).to_be(20, 'manual setter (x) check via index');

      expect(component.rotation).to_be_instance_of(GeneratedExtendVec3, 'extended instance check');
   });
});