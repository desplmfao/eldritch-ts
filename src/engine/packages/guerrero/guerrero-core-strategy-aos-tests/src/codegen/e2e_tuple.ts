'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/codegen/e2e_tuple.ts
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

   describe('codegen e2e - tuples', () => {
      const source_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, str, bool, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class TupleComponent {
   // a tuple with a dynamic element
   data!: t<[u32, str, bool]>;
}\
`;

      let GeneratedTupleComponent: any;
      let allocator: IAllocator;
      let component: any;
      let temp_src_dir: string;
      let temp_out_dir: string;

      before_each(async () => {
         temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
         temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-tuple-'));
         temp_dirs_to_clean.push(temp_out_dir);

         await fs.mkdir(temp_src_dir, { recursive: true });
         const temp_src_file = path.join(temp_src_dir, 'components.ts');
         await fs.writeFile(temp_src_file, source_code, 'utf-8');

         const compiled_file_path = path.join(temp_out_dir, 'components.js');
         const project_root = (await find_git_root(process.cwd())) || process.cwd();

         await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'aos');

         const generated_module = await import(compiled_file_path);
         GeneratedTupleComponent = generated_module.TupleComponent;

         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 16));
         const ptr = allocator.allocate(GeneratedTupleComponent.z_$schema.total_size, GeneratedTupleComponent);
         component = new GeneratedTupleComponent(allocator.buffer, ptr, allocator);
      });

      after_each(async () => {
         // await fs.rm(temp_src_dir, { recursive: true, force: true });
      });

      it('should generate a functional view and handle tuple operations', () => {
         expect(component).to_be_defined('component instance check');

         component.data[0] = 123;
         component.data[1] = 'hello tuple';
         component.data[2] = true;

         expect(component.data[0]).to_be(123, 'tuple index 0: u32 match');
         expect(component.data[1]).to_be('hello tuple', 'tuple index 1: str match');
         expect(component.data[2]).to_be(true, 'tuple index 2: bool match');
      });

      it('should be iterable', () => {
         component.data[0] = 42;
         component.data[1] = 'iterable';
         component.data[2] = false;

         const collected = [...component.data];
         expect(collected).to_equal([42, 'iterable', false], 'tuple iterator check');
      });

      describe('iterators', () => {
         before_each(() => {
            component.data[0] = 42;
            component.data[1] = 'iterable';
            component.data[2] = false;
         });

         it('should iterate over values', () => {
            const collected = [...component.data.values()];

            expect(collected).to_equal([42, 'iterable', false], 'values() iterator check');
         });

         it('should iterate over keys', () => {
            const collected = [...component.data.keys()];

            expect(collected).to_equal([0, 1, 2], 'keys() iterator check');
         });

         it('should iterate over entries', () => {
            const collected = [...component.data.entries()];

            expect(collected).to_equal([[0, 42], [1, 'iterable'], [2, false]], 'entries() iterator check');
         });
      });

      it('free() should deallocate all dynamic sub-properties within the tuple', () => {
         component.data[1] = 'a string to be freed';

         const free_spy = spy_on(allocator, 'free');
         component.free();

         expect(free_spy).to_have_been_called_times(1, 'expected exactly 1 call to free the dynamic string in the tuple');
         free_spy.mock_restore();
      });

      it('z_$copy_from() should perform a deep copy of all data', () => {
         const temp_buffer = new ArrayBuffer(GeneratedTupleComponent.z_$schema.total_size);
         const source_component = new GeneratedTupleComponent(temp_buffer, 0, allocator);
         source_component.data[0] = 999;
         source_component.data[1] = 'source string';
         source_component.data[2] = true;

         component.z_$copy_from(source_component);

         expect(component.data[0]).to_be(999, 'copy check: index 0');
         expect(component.data[1]).to_be('source string', 'copy check: index 1');
         expect(component.data[2]).to_be(true, 'copy check: index 2');

         source_component.data[1] = 'modified source';
         expect(component.data[1]).to_be('source string', 'persistence check: source change should not affect copy');
      });

      it('should allow setting the whole tuple from an iterable', () => {
         component.data = [456, 'set from array', false];

         expect(component.data[0]).to_be(456, 'mass set check: index 0');
         expect(component.data[1]).to_be('set from array', 'mass set check: index 1');
         expect(component.data[2]).to_be(false, 'mass set check: index 2');
      });
   });
}