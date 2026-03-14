'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/codegen/e2e_fixed_string.ts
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

   describe('codegen e2e - fixed strings (char<N>)', () => {
      const source_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, char } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class FixedStringComponent {
   name!: t<char<16>>;
   code!: t<char<4>>;
}\
`;

      let GeneratedComponent: any;
      let allocator: IAllocator;
      let component: any;
      let temp_src_dir: string;
      let temp_out_dir: string;

      before_each(async () => {
         temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
         temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-fixed-string-'));
         temp_dirs_to_clean.push(temp_out_dir);

         await fs.mkdir(temp_src_dir, { recursive: true });
         const temp_src_file = path.join(temp_src_dir, 'fixed_str_comp.ts');
         await fs.writeFile(temp_src_file, source_code, 'utf-8');

         const compiled_file_path = path.join(temp_out_dir, 'fixed_str_comp.js');
         const project_root = (await find_git_root(process.cwd())) || process.cwd();

         await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'aos');

         const generated_module = await import(compiled_file_path);
         GeneratedComponent = generated_module.FixedStringComponent;

         allocator = new TlsfAllocator(new ArrayBuffer(16384));
         const ptr = allocator.allocate(GeneratedComponent.z_$schema.total_size, GeneratedComponent);
         component = new GeneratedComponent(allocator.buffer, ptr, allocator);
      });

      after_each(async () => {
         // await fs.rm(temp_src_dir, { recursive: true, force: true });
      });

      it('should initialize with empty strings', () => {
         expect(component.name).to_be('', 'initial 16-byte string');
         expect(component.code).to_be('', 'initial 4-byte string');
      });

      it('should set and get short strings correctly', () => {
         component.name = 'player1';
         expect(component.name).to_be('player1');

         component.code = 'ABC';
         expect(component.code).to_be('ABC');
      });

      it('should truncate strings that exceed the buffer length', () => {
         const long_name = 'this_is_way_too_long_for_16_bytes';
         component.name = long_name;
         expect(component.name).to_be('this_is_way_too_', 'should truncate to 16 bytes');

         component.code = '123456';
         expect(component.code).to_be('1234', 'should truncate to 4 bytes');
      });

      it('should null-pad shorter strings to clear previous data', () => {
         component.code = 'AAAA';
         expect(component.code).to_be('AAAA');

         const view = new DataView(allocator.buffer, component.z_$byte_offset);
         const code_offset = 16;

         expect(view.getUint8(code_offset + 3)).to_be(65, 'last byte is A');

         component.code = 'B';
         expect(component.code).to_be('B');

         expect(view.getUint8(code_offset)).to_be(66, 'first byte is B');
         expect(view.getUint8(code_offset + 1)).to_be(0, 'second byte is null');
         expect(view.getUint8(code_offset + 2)).to_be(0, 'third byte is null');
         expect(view.getUint8(code_offset + 3)).to_be(0, 'fourth byte is null');
      });

      it('should handle utf-8 characters correctly', () => {
         component.code = 'ñ€';

         const val = component.code;
         expect(val.startsWith('ñ')).to_be(true);

         component.name = 'Hëllö';
         expect(component.name).to_be('Hëllö');
      });
   });
}