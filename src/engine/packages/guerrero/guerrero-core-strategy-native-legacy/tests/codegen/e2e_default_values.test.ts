'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/tests/codegen/e2e_default_values.test.ts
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

describe('codegen e2e - native strategy default values', () => {
   const source_code = `\
import { Reflectable, ReflectProperty } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, str, fixed_arr, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class NestedStruct {
   @ReflectProperty({ default_value: 99 })
   id!: t<u32>;
}

@Reflectable()
export class ComponentWithDefaults {
   @ReflectProperty({ default_value: 42 })
   primitive!: t<u32>;

   @ReflectProperty({ default_value: { id: 123 } })
   nested_struct!: t<NestedStruct>;

   @ReflectProperty({ default_value: [{ id: 10 }, { id: 20 }] })
   nested_array!: t<fixed_arr<NestedStruct, 2>>;

   @ReflectProperty({ default_value: ['hello', 'world'] })
   string_array!: t<str[]>;
}\
`;

   let GeneratedComponent: any;
   let component: any;
   let temp_src_dir: string;
   let temp_out_dir: string;

   before_each(async () => {
      temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
      temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-native-defaults-'));
      temp_dirs_to_clean.push(temp_out_dir);

      await fs.mkdir(temp_src_dir, { recursive: true });
      const temp_src_file = path.join(temp_src_dir, 'components.ts');
      await fs.writeFile(temp_src_file, source_code, 'utf-8');

      const compiled_file_path = path.join(temp_out_dir, 'components.js');
      const project_root = (await find_git_root(process.cwd())) ?? process.cwd();

      await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'native');

      const generated_module = await import(compiled_file_path);
      GeneratedComponent = generated_module.ComponentWithDefaults;
      component = new GeneratedComponent();
   });

   after_each(async () => {
      // await fs.rm(temp_src_dir, { recursive: true, force: true });
   });

   it('should correctly initialize a primitive property with its default value', () => {
      expect(component.primitive).to_be(42, 'primitive default should be 42');
   });

   it('should correctly initialize a nested struct with its default value', () => {
      expect(component.nested_struct).to_be_defined('nested struct should be instantiated');
      expect(component.nested_struct.id).to_be(123, 'nested member default check');
   });

   it('should correctly initialize a fixed array of nested structs', () => {
      expect(component.nested_array).to_be_defined('fixed array instantiated');
      expect(component.nested_array.length).to_be(2, 'fixed array length check');
      expect(component.nested_array[0].id).to_be(10, 'element 0 default id');
      expect(component.nested_array[1].id).to_be(20, 'element 1 default id');
   });

   it('should correctly initialize a dynamic array of strings', () => {
      expect(component.string_array).to_be_defined('dynamic array instantiated');
      expect(component.string_array.length).to_be(2, 'dynamic array length check');
      expect(component.string_array[0]).to_be('hello', 'element 0 default');
      expect(component.string_array[1]).to_be('world', 'element 1 default');
   });

   it('should allow overwriting default values after construction', () => {
      component.primitive = 999;
      expect(component.primitive).to_be(999, 'primitive override check');

      component.nested_struct.id = 777;
      expect(component.nested_struct.id).to_be(777, 'nested override check');

      component.nested_array[0].id = 11;
      expect(component.nested_array[0].id).to_be(11, 'array element override check');

      component.string_array.push('!');
      expect(component.string_array).to_equal(['hello', 'world', '!'], 'array mutation check');
   });
});