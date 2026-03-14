'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/codegen/e2e_dynamic_string.ts
 */

import { describe, it, expect, after_all, before_each, spy_on, after_each } from '@eldritch-engine/test/index';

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

   describe('codegen e2e - dynamic strings', () => {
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
      let allocator: IAllocator;
      let component: any;
      let temp_src_dir: string;
      let temp_out_dir: string;

      before_each(async () => {
         temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
         temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-strings-'));
         temp_dirs_to_clean.push(temp_out_dir);

         await fs.mkdir(temp_src_dir, { recursive: true });
         const temp_src_file = path.join(temp_src_dir, 'string_component.ts');
         await fs.writeFile(temp_src_file, source_code, 'utf-8');

         const compiled_file_path = path.join(temp_out_dir, 'string_component.js');
         const project_root = (await find_git_root(process.cwd())) || process.cwd();

         await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'aos');

         const generated_module = await import(compiled_file_path);
         GeneratedStringComponent = generated_module.StringComponent;

         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 16));
         const ptr = allocator.allocate(GeneratedStringComponent.z_$schema.total_size, GeneratedStringComponent);
         component = new GeneratedStringComponent(allocator.buffer, ptr, allocator);
      });

      after_each(async () => {
         // await fs.rm(temp_src_dir, { recursive: true, force: true });
      });

      it('should initialize with default values', () => {
         expect(component.name).to_be('', 'required string should default to empty string');
         expect(component.description).to_be_undefined('optional string should default to undefined/none');
      });

      it('should set and get a required string', () => {
         component.name = 'hello world';
         expect(component.name).to_be('hello world', 'set/get string value check');
      });

      it('should set, get, and clear an optional string', () => {
         component.description = 'optional description';
         expect(component.description).to_be('optional description', 'set optional string');

         component.description = null;
         expect(component.description).to_be_undefined('optional string cleared via null');

         component.description = 'set again';
         expect(component.description).to_be('set again', 're-set optional string');

         component.description = undefined;
         expect(component.description).to_be_undefined('optional string cleared via undefined');
      });

      it('should handle reallocation correctly', () => {
         component.name = 'short';
         expect(component.name).to_be('short', 'initial value check');

         component.name = 'a much longer string that will cause a reallocation';
         expect(component.name).to_be('a much longer string that will cause a reallocation', 'grown value check');

         component.name = 'tiny';
         expect(component.name).to_be('tiny', 'shrunk value check');
      });

      it('z_$copy_from() should perform a deep copy', () => {
         const temp_buffer = new ArrayBuffer(GeneratedStringComponent.z_$schema.total_size);
         const source_component = new GeneratedStringComponent(temp_buffer, 0, allocator);
         source_component.name = 'source name';
         source_component.description = 'source description';

         component.z_$copy_from(source_component);

         expect(component.name).to_be('source name', 'deep copy: name');
         expect(component.description).to_be('source description', 'deep copy: description');

         source_component.name = 'modified name';
         source_component.description = 'modified description';

         expect(component.name).to_be('source name', 'persistence check: name');
         expect(component.description).to_be('source description', 'persistence check: description');
      });

      it('free() should deallocate all dynamic sub-properties', () => {
         component.name = 'a string to be freed';
         component.description = 'another string to be freed';

         const free_spy = spy_on(allocator, 'free');
         component.free();

         expect(free_spy.mock.calls.length).to_be(2, 'expected 2 calls to free for name and description strings');
         free_spy.mock_restore();

         expect(component.name).to_be('', 'name cleared after free');
         expect(component.description).to_be_undefined('description cleared after free');
      });
   });
}