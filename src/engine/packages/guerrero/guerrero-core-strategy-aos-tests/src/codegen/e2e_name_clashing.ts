'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/codegen/e2e_name_clashing.ts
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

   describe('codegen e2e - name clashing prevention', () => {
      const module_a_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, u32 } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class CommonName {
   val_a!: t<u32>;
}
`;

      const module_b_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, f32 } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class CommonName {
   val_b!: t<f32>;
}
`;

      const consumer_a_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t } from '@eldritch-engine/type-utils/guerrero/markers';

import { CommonName } from './module_a';

@Reflectable()
export class ConsumerA {
   ref!: t<CommonName>;
}
`;

      const consumer_b_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t } from '@eldritch-engine/type-utils/guerrero/markers';

import { CommonName } from './module_b';

@Reflectable()
export class ConsumerB {
   ref!: t<CommonName>;
}
`;

      const main_code = `\
export { ConsumerA } from './consumer_a';
export { ConsumerB } from './consumer_b';

export { CommonName as CommonNameA } from './module_a';
export { CommonName as CommonNameB } from './module_b';
`;

      let GeneratedConsumerA: any;
      let GeneratedConsumerB: any;
      let GeneratedCommonA: any;
      let GeneratedCommonB: any;
      let allocator: IAllocator;
      let temp_allocator: IAllocator;
      let temp_src_dir: string;
      let temp_out_dir: string;

      before_each(async () => {
         temp_src_dir = path.join(import.meta.dir, '../../src/__generated__/clashing_multi');
         temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-clashing-multi-'));
         temp_dirs_to_clean.push(temp_out_dir);

         await fs.mkdir(temp_src_dir, { recursive: true });

         await fs.writeFile(path.join(temp_src_dir, 'module_a.ts'), module_a_code, 'utf-8');
         await fs.writeFile(path.join(temp_src_dir, 'module_b.ts'), module_b_code, 'utf-8');
         await fs.writeFile(path.join(temp_src_dir, 'consumer_a.ts'), consumer_a_code, 'utf-8');
         await fs.writeFile(path.join(temp_src_dir, 'consumer_b.ts'), consumer_b_code, 'utf-8');
         await fs.writeFile(path.join(temp_src_dir, 'main.ts'), main_code, 'utf-8');

         const compiled_file_path = path.join(temp_out_dir, 'main.js');
         const project_root = (await find_git_root(process.cwd())) || process.cwd();

         await compile_single_file_for_test(
            path.join(temp_src_dir, 'main.ts'),
            compiled_file_path,
            project_root,
            base_config,
            'aos'
         );

         const generated_module = await import(compiled_file_path);

         GeneratedConsumerA = generated_module.ConsumerA;
         GeneratedConsumerB = generated_module.ConsumerB;
         GeneratedCommonA = generated_module.CommonNameA;
         GeneratedCommonB = generated_module.CommonNameB;

         allocator = new TlsfAllocator(new ArrayBuffer(16384));
         temp_allocator = new TlsfAllocator(new ArrayBuffer(16384));
      });

      after_each(async () => {
         // await fs.rm(temp_src_dir, { recursive: true, force: true });
      });

      it('should distinguish between identically named structs from different files', () => {
         const consumer_a_ptr = allocator.allocate(GeneratedConsumerA.z_$schema.total_size, GeneratedConsumerA);
         const consumer_a = new GeneratedConsumerA(allocator.buffer, consumer_a_ptr, allocator);

         const consumer_b_ptr = allocator.allocate(GeneratedConsumerB.z_$schema.total_size, GeneratedConsumerB);
         const consumer_b = new GeneratedConsumerB(allocator.buffer, consumer_b_ptr, allocator);

         const source_a_ptr = temp_allocator.allocate(GeneratedCommonA.z_$schema.total_size);
         const source_a = new GeneratedCommonA(temp_allocator.buffer, source_a_ptr, temp_allocator);
         source_a.val_a = 123;

         const source_b_ptr = temp_allocator.allocate(GeneratedCommonB.z_$schema.total_size);
         const source_b = new GeneratedCommonB(temp_allocator.buffer, source_b_ptr, temp_allocator);
         source_b.val_b = 456.78;

         consumer_a.ref = source_a;
         consumer_b.ref = source_b;

         expect(consumer_a.ref.val_a).to_be(123, 'ConsumerA should have val_a from module_a');
         expect('val_b' in consumer_a.ref).to_be(false, 'ConsumerA should NOT have val_b');

         expect(consumer_b.ref.val_b).to_be_close_to(456.78, 2, 'ConsumerB should have val_b from module_b');
         expect('val_a' in consumer_b.ref).to_be(false, 'ConsumerB should NOT have val_a');

         const schema_a = GeneratedConsumerA.z_$schema;
         const ref_prop_a = schema_a.properties[0];
         expect(ref_prop_a.size).to_be(4, 'module_a struct size should be 4 (u32)');

         const schema_b = GeneratedConsumerB.z_$schema;
         const ref_prop_b = schema_b.properties[0];
         expect(ref_prop_b.size).to_be(4, 'module_b struct size should be 4 (f32)');

         expect(consumer_a.ref instanceof GeneratedCommonA).to_be(true, 'ConsumerA.ref should be instance of CommonNameA');
         expect(consumer_b.ref instanceof GeneratedCommonB).to_be(true, 'ConsumerB.ref should be instance of CommonNameB');
      });
   });
}