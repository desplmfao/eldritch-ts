'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/tests/codegen/e2e_dynamic_blob.test.ts
 */

import { describe, it, expect, after_all, before_each, after_each } from '@eldritch-engine/test/index';

import { promises as fs } from 'node:fs';
import { default as path } from 'node:path';
import { default as os } from 'node:os';

import { base_config } from '@eldritch-engine/builder-core/index';
import { compile_single_file_for_test } from '@eldritch-engine/builder-core/compile_tests';

import { find_git_root } from '@eldritch-engine/utils/misc';

const temp_dirs_to_clean: string[] = [];

after_all(async () => {
   for (const dir of temp_dirs_to_clean) {
      try {
         await fs.rm(dir, { recursive: true, force: true });
      } catch (e) {
         // ignore
      }
   }
});

describe('codegen e2e - native blob', () => {
   const source_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, blob, u32, f32 } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class NativeBlobComponent {
   raw_data!: t<blob>;
   index_buffer!: t<blob<u32>>;
   vertex_buffer!: t<blob<f32>>;
}\
`;

   let GeneratedComponent: any;
   let component: any;
   let temp_src_dir: string;
   let temp_out_dir: string;

   before_each(async () => {
      temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
      temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-native-blob-gen-'));
      temp_dirs_to_clean.push(temp_out_dir);

      await fs.mkdir(temp_src_dir, { recursive: true });
      const temp_src_file = path.join(temp_src_dir, 'component.ts');
      await fs.writeFile(temp_src_file, source_code, 'utf-8');

      const compiled_file_path = path.join(temp_out_dir, 'component.js');
      const project_root = (await find_git_root(process.cwd())) || process.cwd();

      await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'native');

      const generated_module = await import(compiled_file_path);
      GeneratedComponent = generated_module.NativeBlobComponent;
      component = new GeneratedComponent();
   });

   it('should initialize with correct TypedArray types', () => {
      expect(component.raw_data).to_be_instance_of(Uint8Array);
      expect(component.index_buffer).to_be_instance_of(Uint32Array);
      expect(component.vertex_buffer).to_be_instance_of(Float32Array);
   });

   it('should accept and store copies of typed data', () => {
      const indices = new Uint32Array([10, 20, 30]);
      component.index_buffer = indices;

      expect(component.index_buffer).to_equal(indices);
      expect(component.index_buffer).not.to_be(indices, 'should be a copy (value semantics)');
      expect(component.index_buffer).to_be_instance_of(Uint32Array);

      const vertices = new Float32Array([0.5, 1.0, -0.5]);
      component.vertex_buffer = vertices;
      expect(component.vertex_buffer[0]).to_be(0.5);
      expect(component.vertex_buffer).to_be_instance_of(Float32Array);
   });

   it('z_$copy_from should perform deep copy of typed blobs', () => {
      const source = new GeneratedComponent();
      source.index_buffer = new Uint32Array([1, 2, 3]);

      component.z_$copy_from(source);

      expect(component.index_buffer).to_equal(new Uint32Array([1, 2, 3]));
      expect(component.index_buffer).not.to_be(source.index_buffer);
   });
});