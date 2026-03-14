'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/codegen/e2e_pick.ts
 */

import { describe, it, expect, after_all, before_each, spy_on } from '@eldritch-engine/test/index';

import { promises as fs } from 'node:fs';
import { default as path } from 'node:path';
import { default as os } from 'node:os';

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { NULLPTR } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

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

   describe('codegen e2e - Pick<T, K>', () => {
      const source_code = `\
import { Reflectable, ReflectProperty } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, str, f32, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class BaseEntity {
   id!: t<u32>;
}

@Reflectable()
export class Player extends BaseEntity {
   name!: t<str>;
   health!: t<f32>;
   score!: t<u32>;
}

@Reflectable()
export class PickComponent {
   stats!: t<Pick<Player, 'id' | 'score'>>;
   identity!: t<Pick<Player, 'name'>>;
}
`;

      let GeneratedPickComponent: any;
      let allocator: IAllocator;
      let component: any;
      let temp_src_dir: string;
      let temp_out_dir: string;

      before_each(async () => {
         temp_src_dir = path.join(import.meta.dir, '../../src/__generated__/pick_test');
         temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-pick-'));
         temp_dirs_to_clean.push(temp_out_dir);

         await fs.mkdir(temp_src_dir, { recursive: true });
         const temp_src_file = path.join(temp_src_dir, 'pick_comp.ts');
         await fs.writeFile(temp_src_file, source_code, 'utf-8');

         const compiled_file_path = path.join(temp_out_dir, 'pick_comp.js');
         const project_root = (await find_git_root(process.cwd())) || process.cwd();

         await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'aos');

         const generated_module = await import(compiled_file_path);
         GeneratedPickComponent = generated_module.PickComponent;

         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 4));
         const ptr = allocator.allocate(GeneratedPickComponent.z_$schema.total_size, GeneratedPickComponent);
         component = new GeneratedPickComponent(allocator.buffer, ptr, allocator);
      });

      /// #if RUNTIME_GUERRERO_DEBUG_SCHEMA
      it('should generate a schema with filtered properties and compacted size', () => {
         const stats_prop = GeneratedPickComponent.z_$schema.properties.find((p: any) => p.property_key === 'stats');
         const stats_schema = stats_prop.binary_info.element_schema ?? stats_prop.get_struct_schema();

         expect(stats_schema).to_be_defined('stats schema');
         expect(stats_schema.total_size).to_be(8, 'Pick<Player, id|score> size should be 8 bytes');

         expect(stats_schema.properties.length).to_be(2);

         const p1 = stats_schema.properties[0];
         const p2 = stats_schema.properties[1];

         expect(p1.property_key).to_be('id');
         expect(p1.offset).to_be(0);

         expect(p2.property_key).to_be('score');
         expect(p2.offset).to_be(4, 'score should be shifted to offset 4 (was 12)');
      });
      /// #endif

      it('should allow reading and writing to picked primitive properties', () => {
         const stats = component.stats;
         expect(stats).to_be_defined();

         stats.id = 101;
         stats.score = 5000;

         expect(stats.id).to_be(101);
         expect(stats.score).to_be(5000);

         const base = stats.z_$byte_offset;
         const view = new DataView(allocator.buffer);

         expect(view.getUint32(base, true)).to_be(101);
         expect(view.getUint32(base + 4, true)).to_be(5000);
      });

      it('should ensure omitted properties are not accessible on the view', () => {
         const stats = component.stats;

         expect((stats as any).name).to_be_undefined();
         expect((stats as any).health).to_be_undefined();
      });

      it('should handle dynamic properties in Pick', () => {
         const ident = component.identity;
         expect(ident).to_be_defined();

         ident.name = 'eldritch';
         expect(ident.name).to_be('eldritch');

         const ptr = ident.z_$byte_offset;
         const str_ptr = new DataView(allocator.buffer).getUint32(ptr, true);
         expect(str_ptr).not.to_be(NULLPTR, 'string pointer should be allocated');
      });

      it('should correctly free dynamic memory in Picked views', () => {
         const ident = component.identity;
         ident.name = 'to be freed';

         const free_spy = spy_on(allocator, 'free');

         component.free();

         expect(free_spy).to_have_been_called();
      });
   });
}