'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/tests/codegen/e2e_tuple.test.ts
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

describe('codegen e2e - native strategy tuples', () => {
   const source_code = `\
import { Reflectable, ReflectProperty } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, str, bool, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class TupleComponent {
   // a tuple with a dynamic element
   @ReflectProperty({ use_deep_equality: true })
   data!: t<[u32, str, bool]>;
}\
`;

   let GeneratedTupleComponent: any;
   let component: any;
   let temp_src_dir: string;
   let temp_out_dir: string;

   before_each(async () => {
      temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
      temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-native-tuple-'));
      temp_dirs_to_clean.push(temp_out_dir);

      await fs.mkdir(temp_src_dir, { recursive: true });
      const temp_src_file = path.join(temp_src_dir, 'components.ts');
      await fs.writeFile(temp_src_file, source_code, 'utf-8');

      const compiled_file_path = path.join(temp_out_dir, 'components.js');
      const project_root = (await find_git_root(process.cwd())) ?? process.cwd();

      await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'native');

      const generated_module = await import(compiled_file_path);
      GeneratedTupleComponent = generated_module.TupleComponent;
      component = new GeneratedTupleComponent();
   });

   after_each(async () => {
      // await fs.rm(temp_src_dir, { recursive: true, force: true });
   });

   it('should generate a functional class and initialize with default values', () => {
      expect(component).to_be_defined('component instance created');
      expect(component.data).to_equal([0, '', false], 'tuple should default to [0, "", false] in native strategy');
   });

   it('should handle tuple operations', () => {
      component.data[0] = 123;
      component.data[1] = 'hello tuple';
      component.data[2] = true;

      expect(component.data[0]).to_be(123, 'tuple index 0 lookup');
      expect(component.data[1]).to_be('hello tuple', 'tuple index 1 lookup');
      expect(component.data[2]).to_be(true, 'tuple index 2 lookup');
   });

   it('should be iterable', () => {
      component.data = [42, 'iterable', false];
      const collected = [...component.data];
      expect(collected).to_equal([42, 'iterable', false], 'iterator check');
   });

   it('z_$copy_from() should perform a deep copy of all data', () => {
      const source_component = new GeneratedTupleComponent();
      source_component.data = [999, 'source string', true];

      component.z_$copy_from(source_component);

      expect(component.data).to_equal([999, 'source string', true], 'copy check: full array');

      source_component.data[1] = 'modified source';
      expect(component.data).to_equal([999, 'source string', true], 'persistence check: copy remains unchanged');
   });

   it('should support z_$hash and z_$equals for tuples', () => {
      const t1 = new GeneratedTupleComponent();
      t1.data = [1, 'a', true];

      const t2 = new GeneratedTupleComponent();
      t2.data = [1, 'a', true];

      const t3 = new GeneratedTupleComponent();
      t3.data = [1, 'b', true];

      expect(t1.z_$equals(t2)).to_be(true, 'identical tuples equal');
      expect(t1.z_$hash()).to_be(t2.z_$hash(), 'identical tuples same hash');

      expect(t1.z_$equals(t3)).to_be(false, 'different values inequality');
   });
});