'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/tests/codegen/e2e_enum_array.test.ts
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

describe('codegen e2e - native strategy enum arrays', () => {
   const source_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t } from '@eldritch-engine/type-utils/guerrero/markers';

export enum CommandNodeType {
   Literal,
   Argument,
   Alias,
}

@Reflectable()
export class CommandNodeComponent {
   path_node_types!: t<CommandNodeType[]>;
}\
`;

   let GeneratedComponent: any;
   let EnumType: any;
   let component: any;
   let temp_src_dir: string;
   let temp_out_dir: string;

   before_each(async () => {
      temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
      temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-native-enum-arr-'));
      temp_dirs_to_clean.push(temp_out_dir);

      await fs.mkdir(temp_src_dir, { recursive: true });
      const temp_src_file = path.join(temp_src_dir, 'components.ts');
      await fs.writeFile(temp_src_file, source_code, 'utf-8');

      const compiled_file_path = path.join(temp_out_dir, 'components.js');
      const project_root = (await find_git_root(process.cwd())) || process.cwd();

      await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'native');

      const generated_module = await import(compiled_file_path);
      GeneratedComponent = generated_module.CommandNodeComponent;
      EnumType = generated_module.CommandNodeType;
      component = new GeneratedComponent();
   });

   after_each(async () => {
      // await fs.rm(temp_src_dir, { recursive: true, force: true });
   });

   /// #if RUNTIME_GUERRERO_DEBUG_SCHEMA
   it('should generate a valid schema for array of enums', () => {
      const schema = GeneratedComponent.z_$schema;
      const prop = schema.properties[0];

      expect(prop.type).to_be('CommandNodeType[]', 'property type check');
      expect(prop.binary_info.element_type).to_be('CommandNodeType', 'element type check');
   });
   /// #endif

   it('should allow usage of the array', () => {
      component.path_node_types.push(EnumType.Literal);
      component.path_node_types.push(EnumType.Argument);

      expect(component.path_node_types).to_equal([0, 1]);
   });

   it('should support z_$hash and z_$equals for enum arrays', () => {
      const c1 = new GeneratedComponent();
      c1.path_node_types.push(EnumType.Literal, EnumType.Alias);

      const c2 = new GeneratedComponent();
      c2.path_node_types.push(EnumType.Literal, EnumType.Alias);

      const c3 = new GeneratedComponent();
      c3.path_node_types.push(EnumType.Alias, EnumType.Literal);

      expect(c1.z_$equals(c2)).to_be(true, 'identical enum arrays equal');
      expect(c1.z_$hash()).to_be(c2.z_$hash(), 'identical enum arrays same hash');

      expect(c1.z_$equals(c3)).to_be(false, 'different order inequality');
      expect(c1.z_$hash()).not.to_be(c3.z_$hash(), 'different order different hash');
   });
});