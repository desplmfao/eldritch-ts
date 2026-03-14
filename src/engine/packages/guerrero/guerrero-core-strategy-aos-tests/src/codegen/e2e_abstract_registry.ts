'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/codegen/e2e_abstract_registry.ts
 */

import { describe, it, expect, after_all, before_each } from '@eldritch-engine/test/index';

import { promises as fs } from 'node:fs';
import { default as path } from 'node:path';
import { default as os } from 'node:os';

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

   describe('codegen e2e - abstract registry injection', () => {
      const source_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import { define_abstract_registry } from '@eldritch-engine/guerrero-core/utils/registry';
import type { t, u32 } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export abstract class BaseItem {
   id!: t<u32>;
}

@Reflectable()
export class Sword extends BaseItem {
   damage!: t<u32>;
}

@Reflectable()
export class Shield extends BaseItem {
   defense!: t<u32>;
}

@Reflectable()
export class Potion extends BaseItem {
   heal_amount!: t<u32>;
}

// this should be transformed by the build system
// from: define_abstract_registry(BaseItem)
// to: get_ABSTRACT_BaseItem()
export const ALL_ITEM_TYPES = define_abstract_registry(BaseItem);
`;

      let GeneratedModule: any;
      let temp_src_dir: string;
      let temp_out_dir: string;
      let compiled_file_path: string;

      before_each(async () => {
         temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
         temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-registry-'));
         temp_dirs_to_clean.push(temp_out_dir);

         await fs.mkdir(temp_src_dir, { recursive: true });
         const temp_src_file = path.join(temp_src_dir, 'registry_test.ts');
         await fs.writeFile(temp_src_file, source_code, 'utf-8');

         compiled_file_path = path.join(temp_out_dir, 'registry_test.js');
         const project_root = (await find_git_root(process.cwd())) || process.cwd();

         await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'aos');

         GeneratedModule = await import(compiled_file_path);
      });

      it('should populate the registry array with concrete implementations', () => {
         const registry = GeneratedModule.ALL_ITEM_TYPES;

         expect(Array.isArray(registry)).to_be(true, 'registry should be an array');

         expect(registry.length).to_be(4, 'should contain null + 3 concrete classes');
         expect(registry[0]).to_be(null, 'index 0 should be null');

         const concrete_factories = registry.slice(1);
         const concrete_constructors = concrete_factories.map((fn: () => any) => fn());
         const class_names = concrete_constructors.map((ctor: any) => ctor.name);

         expect(class_names).to_contain('Sword');
         expect(class_names).to_contain('Shield');
         expect(class_names).to_contain('Potion');
      });

      it('should verify the source code transformation', async () => {
         const compiled_code = await fs.readFile(compiled_file_path, 'utf-8');

         expect(compiled_code).not.to_contain('define_abstract_registry(BaseItem)', 'original marker call should be replaced');
         expect(compiled_code).to_match(/get_ABSTRACT_.*BaseItem\(\)/, 'should call the generated registry getter');
         expect(compiled_code).to_contain('guerrero_internal', 'should import from internal views');
      });

      it('should allow instantiating classes from the registry', () => {
         const registry = GeneratedModule.ALL_ITEM_TYPES;

         const SwordFactory = registry.slice(1).find((fn: () => any) => fn().name === 'Sword');
         const SwordCtor = SwordFactory();

         expect(SwordCtor).to_be_defined();

         const mock_buffer = new ArrayBuffer(128);
         const instance = new SwordCtor(mock_buffer, 0);

         expect(instance).to_be_defined();
         expect(instance.constructor.name).to_be('Sword');
      });
   });
}