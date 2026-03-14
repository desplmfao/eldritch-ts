'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/codegen/e2e_string_literal.ts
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

   describe('codegen e2e - string literals', () => {
      const source_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class LiteralComponent {
   // standalone literal
   mode!: t<'active'>;

   // union of literals
   direction!: t<'left' | 'right' | 'up' | 'down'>;
   
   // optional literal
   flag?: t<'enabled'>;
}\
`;

      let GeneratedComponent: any;
      let allocator: IAllocator;
      let component: any;
      let temp_src_dir: string;
      let temp_out_dir: string;

      before_each(async () => {
         temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
         temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-literals-'));
         temp_dirs_to_clean.push(temp_out_dir);

         await fs.mkdir(temp_src_dir, { recursive: true });
         const temp_src_file = path.join(temp_src_dir, 'literal_component.ts');
         await fs.writeFile(temp_src_file, source_code, 'utf-8');

         const compiled_file_path = path.join(temp_out_dir, 'literal_component.js');
         const project_root = (await find_git_root(process.cwd())) || process.cwd();

         await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'aos');

         const generated_module = await import(compiled_file_path);
         GeneratedComponent = generated_module.LiteralComponent;

         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 16));
         const ptr = allocator.allocate(GeneratedComponent.z_$schema.total_size, GeneratedComponent);
         component = new GeneratedComponent(allocator.buffer, ptr, allocator);
      });

      after_each(async () => {
         // await fs.rm(temp_src_dir, { recursive: true, force: true });
      });

      it('should allow setting the correct literal value', () => {
         component.mode = 'active';
         expect(component.mode).to_be('active', 'should retrieve exact literal value');
      });

      /// #if IS_SAFETY_ENABLED
      it('should throw when setting an incorrect literal value (safety enabled)', () => {
         expect(() => {
            component.mode = 'inactive';
         }).to_throw(/expected literal 'active'/, 'setter should enforce literal match');
      });
      /// #endif

      it('should handle union of string literals correctly', () => {
         component.direction = 'left';
         expect(component.direction).to_be('left', 'union variant 1');

         component.direction = 'up';
         expect(component.direction).to_be('up', 'union variant 3');
      });

      it('should correctly discriminate between union variants', () => {
         component.direction = 'right';

         expect(component.direction).to_be('right');
      });

      it('should handle optional literals', () => {
         expect(component.flag).to_be_undefined('optional literal defaults to undefined');

         component.flag = 'enabled';
         expect(component.flag).to_be('enabled', 'optional literal set');

         component.flag = undefined;
         expect(component.flag).to_be_undefined('optional literal cleared');
      });

      /// #if IS_SAFETY_ENABLED
      it('should throw when setting incorrect value to optional literal', () => {
         expect(() => {
            component.flag = 'disabled';
         }).to_throw(/expected literal 'enabled'/, 'optional setter should enforce literal match');
      });
      /// #endif
   });
}