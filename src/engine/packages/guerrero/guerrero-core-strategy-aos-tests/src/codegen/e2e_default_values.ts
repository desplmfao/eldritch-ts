'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/codegen/e2e_default_values.ts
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
            // await fs.rm(dir, { recursive: true, force: true });
         } catch (e) {
            // ignore
         }
      }
   });

   describe('codegen e2e - default values', () => {
      const source_code = `\
import { Reflectable, ReflectProperty } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, str, fixed_arr, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class NestedStruct {
   id!: t<u32> = 99;
}

@Reflectable()
export class ComponentWithDefaults {
   primitive!: t<u32> = 42;

   string_array!: t<str[]> = ['hello', 'world'];

   // these require the decorator version because its not possible to use the object as the NestedStruct without a type assertion
   @ReflectProperty({ default_value: { id: 123 } })
   nested_struct!: t<NestedStruct>;

   @ReflectProperty({ default_value: [{ id: 10 }, { id: 20 }] })
   nested_array!: t<fixed_arr<NestedStruct, 2>>;
}\
`;

      let GeneratedComponent: any;
      let allocator: IAllocator;
      let component: any;
      let temp_src_dir: string;
      let temp_out_dir: string;

      before_each(async () => {
         temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
         temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-defaults-'));
         temp_dirs_to_clean.push(temp_out_dir);

         await fs.mkdir(temp_src_dir, { recursive: true });
         const temp_src_file = path.join(temp_src_dir, 'components.ts');
         await fs.writeFile(temp_src_file, source_code, 'utf-8');

         const compiled_file_path = path.join(temp_out_dir, 'components.js');
         const project_root = (await find_git_root(process.cwd())) || process.cwd();

         await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'aos');

         const generated_module = await import(compiled_file_path);
         GeneratedComponent = generated_module.ComponentWithDefaults;

         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 16));
         const ptr = allocator.allocate(GeneratedComponent.z_$schema.total_size, GeneratedComponent);
         component = new GeneratedComponent(allocator.buffer, ptr, allocator, undefined, undefined, true);
      });

      after_each(async () => {
         // await fs.rm(temp_src_dir, { recursive: true, force: true });
      });

      it('should correctly initialize a primitive property with its default value', () => {
         expect(component.primitive).to_be(42, 'primitive default value should be 42');
      });

      it('should correctly initialize a nested struct with its default value', () => {
         expect(component.nested_struct).to_be_defined('nested struct instance should be created');
         expect(component.nested_struct.id).to_be(123, 'nested struct member default value check');
      });

      it('should correctly initialize a fixed array of nested structs', () => {
         expect(component.nested_array).to_be_defined('fixed array instance created');
         expect(component.nested_array.length).to_be(2, 'fixed array length match');
         expect(component.nested_array.get(0).id).to_be(10, 'fixed array element 0 default value');
         expect(component.nested_array.get(1).id).to_be(20, 'fixed array element 1 default value');
      });

      it('should correctly initialize a dynamic array of strings', () => {
         expect(component.string_array).to_be_defined('dynamic array instance created');
         expect(component.string_array.length).to_be(2, 'dynamic array length check');
         expect(component.string_array.get(0)).to_be('hello', 'dynamic array element 0 default');
         expect(component.string_array.get(1)).to_be('world', 'dynamic array element 1 default');
      });

      it('should allow overwriting default values after construction', () => {
         component.primitive = 999;
         expect(component.primitive).to_be(999, 'primitive value update after default init');

         component.nested_struct.id = 777;
         expect(component.nested_struct.id).to_be(777, 'nested struct update after default init');

         component.nested_array.get(0).id = 11;
         expect(component.nested_array.get(0).id).to_be(11, 'fixed array element update after default init');

         component.string_array.push('!');
         expect([...component.string_array]).to_equal(['hello', 'world', '!'], 'dynamic array mutation after default init');
      });
   });
}