'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/codegen/e2e_enum_array.ts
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
            await fs.rm(dir, { recursive: true, force: true });
         } catch (e) {
            // ignore
         }
      }
   });

   describe('codegen e2e - enum arrays', () => {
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
      let allocator: IAllocator;
      let component: any;
      let temp_src_dir: string;
      let temp_out_dir: string;

      before_each(async () => {
         temp_src_dir = path.join(import.meta.dir, '../../src/__generated__/enum_array');
         temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-aos-enum-arr-'));
         temp_dirs_to_clean.push(temp_out_dir);

         await fs.mkdir(temp_src_dir, { recursive: true });
         const temp_src_file = path.join(temp_src_dir, 'components.ts');
         await fs.writeFile(temp_src_file, source_code, 'utf-8');

         const compiled_file_path = path.join(temp_out_dir, 'components.js');
         const project_root = (await find_git_root(process.cwd())) || process.cwd();

         await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'aos');

         const generated_module = await import(compiled_file_path);
         GeneratedComponent = generated_module.CommandNodeComponent;
         EnumType = generated_module.CommandNodeType;

         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 16));
         const ptr = allocator.allocate(GeneratedComponent.z_$schema.total_size, GeneratedComponent);
         component = new GeneratedComponent(allocator.buffer, ptr, allocator);
      });

      /// #if RUNTIME_GUERRERO_DEBUG_SCHEMA
      it('should generate a valid schema for array of enums', () => {
         const schema = GeneratedComponent.z_$schema;
         const prop = schema.properties[0];

         expect(prop.type).to_be('CommandNodeType[]', 'property type check');
      });
      /// #endif

      it('should allow usage of the array', () => {
         component.path_node_types.push(EnumType.Literal);
         component.path_node_types.push(EnumType.Alias);

         expect(component.path_node_types.length).to_be(2);
         expect(component.path_node_types.get(0)).to_be(0);
         expect(component.path_node_types.get(1)).to_be(2);
      });
   });
}