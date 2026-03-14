'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/tests/codegen/e2e_dynamic_sparseset.test.ts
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

describe('codegen e2e - native strategy sparseset', () => {
   const source_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, sparseset, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class SparseSetComponent {
   id!: t<u32>;
   entities!: t<sparseset>;
}\
`;

   let GeneratedSparseSetComponent: any;
   let component: any;
   let temp_src_dir: string;
   let temp_out_dir: string;

   before_each(async () => {
      temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
      temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-native-sparseset-'));
      temp_dirs_to_clean.push(temp_out_dir);

      await fs.mkdir(temp_src_dir, { recursive: true });
      const temp_src_file = path.join(temp_src_dir, 'components.ts');
      await fs.writeFile(temp_src_file, source_code, 'utf-8');

      const compiled_file_path = path.join(temp_out_dir, 'components.js');
      const project_root = (await find_git_root(process.cwd())) || process.cwd();

      await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'native');

      const generated_module = await import(compiled_file_path);
      GeneratedSparseSetComponent = generated_module.SparseSetComponent;
      component = new GeneratedSparseSetComponent();
   });

   after_each(async () => {
      // await fs.rm(temp_src_dir, { recursive: true, force: true });
   });

   it('should generate a functional class and handle basic sparseset operations', () => {
      expect(component).to_be_defined('component instance check');
      component.id = 1;

      expect(component.entities.size).to_be(0, 'initial set size');

      component.entities.add(10);
      component.entities.add(20);
      component.entities.add(5);

      expect(component.entities.size).to_be(3, 'set size after adding 3 items');
      expect(component.entities.has(10)).to_be(true, 'inclusion check for 10');
      expect(component.entities.has(99)).to_be(false, 'exclusion check for 99');

      const elements = [...component.entities.values()].sort((a, b) => a - b);
      expect(elements).to_equal([5, 10, 20], 'iterator content match');

      component.entities.delete(10);
      expect(component.entities.size).to_be(2, 'size check after delete');
      expect(component.entities.has(10)).to_be(false, 'exclusion check after delete');

      component.entities.clear();
      expect(component.entities.size).to_be(0, 'size check after clear');
   });

   it('z_$copy_from() should perform a deep copy of all data', () => {
      const source_component = new GeneratedSparseSetComponent();
      source_component.entities.add(11);
      source_component.entities.add(22);

      component.z_$copy_from(source_component);
      expect(component.entities.size).to_be(2, 'deep copy: size');
      expect(component.entities.has(11)).to_be(true, 'deep copy: element 11');
      expect(component.entities.has(22)).to_be(true, 'deep copy: element 22');

      source_component.entities.add(33);

      expect(component.entities.size).to_be(2, 'persistence check: copy should not reflect source additions');
      expect(component.entities.has(33)).to_be(false, 'persistence check: individual element existence');
   });

   it('should support z_$hash and z_$equals for sparse sets', () => {
      const s1 = new GeneratedSparseSetComponent();
      s1.entities.add(1);
      s1.entities.add(2);

      const s2 = new GeneratedSparseSetComponent();
      s2.entities.add(2);
      s2.entities.add(1);

      const s3 = new GeneratedSparseSetComponent();
      s3.entities.add(1);

      expect(s1.z_$equals(s2)).to_be(true, 'sets with same members equal regardless of order');
      expect(s1.z_$hash()).to_be(s2.z_$hash(), 'sets with same members same hash regardless of order');

      expect(s1.z_$equals(s3)).to_be(false, 'size difference inequality');
   });
});