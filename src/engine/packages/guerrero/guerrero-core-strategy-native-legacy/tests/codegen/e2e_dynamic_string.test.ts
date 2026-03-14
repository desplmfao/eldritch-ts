'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/tests/codegen/e2e_dynamic_string.test.ts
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
         await fs.rm(dir, { recursive: true, force: true });
      } catch (e) {
         // ignore
      }
   }
});

describe('codegen e2e - native strategy strings', () => {
   const source_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { str, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class StringComponent {
   name!: t<str>;
   description?: t<str>;
}\
`;
   let GeneratedStringComponent: any;
   let component: any;
   let temp_src_dir: string;
   let temp_out_dir: string;

   before_each(async () => {
      temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
      temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-native-strings-'));
      temp_dirs_to_clean.push(temp_out_dir);

      await fs.mkdir(temp_src_dir, { recursive: true });
      const temp_src_file = path.join(temp_src_dir, 'string_component.ts');
      await fs.writeFile(temp_src_file, source_code, 'utf-8');

      const compiled_file_path = path.join(temp_out_dir, 'string_component.js');
      const project_root = (await find_git_root(process.cwd())) ?? process.cwd();

      await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'native');

      const generated_module = await import(compiled_file_path);
      GeneratedStringComponent = generated_module.StringComponent;
      component = new GeneratedStringComponent();
   });

   after_each(async () => {
      // await fs.rm(temp_src_dir, { recursive: true, force: true });
   });

   it('should initialize with default values', () => {
      expect(component.name).to_be('', 'required string should default to empty string in native strategy');
      expect(component.description).to_be_undefined('optional string should default to undefined');
   });

   it('should set and get a required string', () => {
      component.name = 'hello world';
      expect(component.name).to_be('hello world', 'set/get value check');
   });

   it('should set, get, and clear an optional string', () => {
      component.description = 'optional description';
      expect(component.description).to_be('optional description', 'optional string set check');

      component.description = null;
      expect(component.description).to_be_undefined('optional string cleared to undefined via null');

      component.description = 'set again';
      expect(component.description).to_be('set again', 'optional string re-set check');
   });

   it('z_$copy_from() should perform a deep copy', () => {
      const source_component = new GeneratedStringComponent();
      source_component.name = 'source name';
      source_component.description = 'source description';

      component.z_$copy_from(source_component);

      expect(component.name).to_be('source name', 'copy check: name');
      expect(component.description).to_be('source description', 'copy check: description');

      source_component.name = 'modified name';
      source_component.description = 'modified description';

      expect(component.name).to_be('source name', 'persistence check: name');
      expect(component.description).to_be('source description', 'persistence check: description');
   });

   it('should support z_$hash and z_$equals for string components', () => {
      const s1 = new GeneratedStringComponent();
      s1.name = 'foo';

      const s2 = new GeneratedStringComponent();
      s2.name = 'foo';

      const s3 = new GeneratedStringComponent();
      s3.name = 'bar';

      expect(s1.z_$equals(s2)).to_be(true, 'matching strings should be equal');
      expect(s1.z_$hash()).to_be(s2.z_$hash(), 'matching strings should have identical hashes');

      expect(s1.z_$equals(s3)).to_be(false, 'different strings should not be equal');
      expect(s1.z_$hash()).not.to_be(s3.z_$hash(), 'different strings should have different hashes');
   });
});