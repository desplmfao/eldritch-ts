'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/tests/codegen/e2e_optional_types.test.ts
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
         await fs.rm(dir, { recursive: true, force: true });
      } catch (e) {
         // ignore
      }
   }
});

describe('codegen e2e - native strategy optional types', () => {
   const source_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, t } from '@eldritch-engine/type-utils/guerrero/markers';

export enum TestEnum {
   A = 1,
   B = 2
}

@Reflectable()
export class NestedData {
   id: t<u32> = 0;
}

@Reflectable()
export class OptionalComponent {
   maybe_enum?: TestEnum;
   maybe_struct?: NestedData;
   maybe_primitive?: t<u32>;
}\
`;

   let GeneratedComponent: any;
   let GeneratedNestedData: any;
   let component: any;
   let temp_src_dir: string;
   let temp_out_dir: string;

   before_each(async () => {
      temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
      temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-native-optional-'));
      temp_dirs_to_clean.push(temp_out_dir);

      await fs.mkdir(temp_src_dir, { recursive: true });
      const temp_src_file = path.join(temp_src_dir, 'components.ts');
      await fs.writeFile(temp_src_file, source_code, 'utf-8');

      const compiled_file_path = path.join(temp_out_dir, 'components.js');
      const project_root = (await find_git_root(process.cwd())) ?? process.cwd();

      await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'native');

      const generated_module = await import(compiled_file_path);
      GeneratedComponent = generated_module.OptionalComponent;
      GeneratedNestedData = generated_module.NestedData;
      component = new GeneratedComponent();
   });

   it('should handle optional enums', () => {
      expect(component.maybe_enum).to_be_undefined('initially undefined');

      component.maybe_enum = 1; // TestEnum.A
      expect(component.maybe_enum).to_be(1, 'enum value set');

      component.maybe_enum = null;
      expect(component.maybe_enum).to_be_undefined('cleared via null');
   });

   it('should handle optional nested structs', () => {
      expect(component.maybe_struct).to_be_undefined('initially undefined');

      const nested = new GeneratedNestedData();
      nested.id = 42;

      component.maybe_struct = nested;
      expect(component.maybe_struct).to_be(nested, 'struct instance set');
      expect(component.maybe_struct.id).to_be(42, 'member integrity');

      component.maybe_struct = undefined;
      expect(component.maybe_struct).to_be_undefined('cleared via undefined');
   });

   it('should handle optional primitives', () => {
      expect(component.maybe_primitive).to_be_undefined('initially undefined');

      component.maybe_primitive = 1337;
      expect(component.maybe_primitive).to_be(1337, 'primitive value set');

      component.maybe_primitive = null;
      expect(component.maybe_primitive).to_be_undefined('cleared');
   });
});