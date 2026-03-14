'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/codegen/e2e_omit.ts
 */

import { describe, it, expect, after_all, before_each, spy_on } from '@eldritch-engine/test/index';

import { promises as fs } from 'node:fs';
import { default as path } from 'node:path';
import { default as os } from 'node:os';

import type { IAllocator, MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';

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

   describe('codegen e2e - Omit<T, K>', () => {
      const source_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, str, f64, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class LargeData {
   a!: t<u32>;
   b!: t<str>;
   c!: t<f64>;
   d!: t<u32>;
}

@Reflectable()
export class OmitComponent {
   lightweight!: t<Omit<LargeData, 'b' | 'c'>>;
   only_string!: t<Omit<LargeData, 'a' | 'c' | 'd'>>;
}
`;

      let GeneratedOmitComponent: any;
      let allocator: IAllocator;
      let component: any;
      let temp_src_dir: string;
      let temp_out_dir: string;

      before_each(async () => {
         temp_src_dir = path.join(import.meta.dir, '../../src/__generated__/omit_test');
         temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-omit-'));
         temp_dirs_to_clean.push(temp_out_dir);

         await fs.mkdir(temp_src_dir, { recursive: true });
         const temp_src_file = path.join(temp_src_dir, 'omit_comp.ts');
         await fs.writeFile(temp_src_file, source_code, 'utf-8');

         const compiled_file_path = path.join(temp_out_dir, 'omit_comp.js');
         const project_root = (await find_git_root(process.cwd())) || process.cwd();

         await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'aos');

         const generated_module = await import(compiled_file_path);
         GeneratedOmitComponent = generated_module.OmitComponent;

         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 4));
         const ptr = allocator.allocate(GeneratedOmitComponent.z_$schema.total_size, GeneratedOmitComponent);
         component = new GeneratedOmitComponent(allocator.buffer, ptr, allocator);
      });

      /// #if RUNTIME_GUERRERO_DEBUG_SCHEMA
      it('should generate correct schema sizes for Omit (compaction)', () => {
         const omit_prop = GeneratedOmitComponent.z_$schema.properties.find((p: any) => p.property_key === 'lightweight');
         const omit_schema = omit_prop.binary_info.element_schema ?? omit_prop.get_struct_schema();

         expect(omit_schema).to_be_defined();
         expect(omit_schema.total_size).to_be(8, 'Omit should compact u32 fields');
         expect(omit_schema.alignment).to_be(4, 'Alignment should drop from 8 (f64) to 4 (u32)');

         expect(omit_schema.properties.length).to_be(2);
         expect(omit_schema.properties[0].property_key).to_be('a');
         expect(omit_schema.properties[1].property_key).to_be('d');
         expect(omit_schema.properties[1].offset).to_be(4, 'd should fill the gap');
      });
      /// #endif

      it('should allow reading and writing to Omitted views', () => {
         const view = component.lightweight;
         expect(view).to_be_defined();

         view.a = 10;
         view.d = 20;

         expect(view.a).to_be(10);
         expect(view.d).to_be(20);

         const base = view.z_$byte_offset;
         const dv = new DataView(allocator.buffer);
         expect(dv.getUint32(base, true)).to_be(10);
         expect(dv.getUint32(base + 4, true)).to_be(20);
      });

      it('should ensure omitted properties are not accessible', () => {
         const view = component.lightweight;

         expect(view.b).to_be_undefined();
         expect(view.c).to_be_undefined();
      });

      it('should handle remaining dynamic properties correctly', () => {
         const str_view = component.only_string;

         str_view.b = 'kept string';
         expect(str_view.b).to_be('kept string');
         expect(str_view.a).to_be_undefined();

         const free_spy = spy_on(allocator, 'free');
         component.free();
         expect(free_spy).to_have_been_called();
      });

      it('should properly calculate has_dynamic_data based on result', () => {
         const light_prop = GeneratedOmitComponent.z_$schema.properties
            .find((p: MetadataProperty) => p.property_key === 'lightweight');

         const light_schema = light_prop.binary_info.element_schema ?? light_prop.get_struct_schema();
         expect(light_schema.has_dynamic_data).to_be(false, 'lightweight view should be static');

         const str_prop = GeneratedOmitComponent.z_$schema.properties
            .find((p: MetadataProperty) => p.property_key === 'only_string');

         const str_schema = str_prop.binary_info.element_schema ?? str_prop.get_struct_schema();
         expect(str_schema.has_dynamic_data).to_be(true, 'only_string view should be dynamic');
      });
   });
}