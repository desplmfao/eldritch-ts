'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/tests/codegen/e2e_fixed_primitives.test.ts
 */

import { describe, it, expect, after_all, after_each } from '@eldritch-engine/test/index';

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
         // await fs.rm(dir, { recursive: true, force: true });
      } catch (e) {
         // ignore
      }
   }
});

describe('codegen e2e - native strategy fixed primitives', () => {
   after_each(async () => {
      // await fs.rm(temp_src_dir, { recursive: true, force: true });
   });

   it('should generate a functional view class with all fixed primitive types and enforce safety checks', async () => {
      const source_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u8, i8, u16, i16, u32, i32, u64, i64, f32, f64, bool, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class AllPrimitivesComponent {
   prop_u8!: t<u8>;
   prop_i8!: t<i8>;
   prop_u16!: t<u16>;
   prop_i16!: t<i16>;
   prop_u32!: t<u32>;
   prop_i32!: t<i32>;
   prop_u64!: t<u64>;
   prop_i64!: t<i64>;
   prop_f32!: t<f32>;
   prop_f64!: t<f64>;
   prop_bool!: t<bool>;
}\
`;
      const temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
      const temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-native-prims-'));
      temp_dirs_to_clean.push(temp_out_dir);

      await fs.mkdir(temp_src_dir, { recursive: true });

      const temp_src_file = path.join(temp_src_dir, 'component.ts');
      await fs.writeFile(temp_src_file, source_code, 'utf-8');

      const compiled_file_path = path.join(temp_out_dir, 'component.js');
      const project_root = await find_git_root(process.cwd()) ?? process.cwd();

      await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'native');

      const generated_module = await import(compiled_file_path);
      const GeneratedComponent = generated_module.AllPrimitivesComponent;
      expect(GeneratedComponent).to_be_defined('GeneratedComponent should be defined');

      const component = new GeneratedComponent();

      component.prop_u8 = 255;
      expect(component.prop_u8).to_be(255, 'u8 max value check');
      /// #if IS_SAFETY_ENABLED
      expect(() => (component.prop_u8 = 256)).to_throw(RangeError, 'u8 overflow check');
      expect(() => (component.prop_u8 = -1)).to_throw(RangeError, 'u8 underflow check');
      /// #endif

      component.prop_i8 = -128;
      expect(component.prop_i8).to_be(-128, 'i8 min value check');
      /// #if IS_SAFETY_ENABLED
      expect(() => (component.prop_i8 = 128)).to_throw(RangeError, 'i8 overflow check');
      expect(() => (component.prop_i8 = -129)).to_throw(RangeError, 'i8 underflow check');
      /// #endif

      component.prop_u16 = 65535;
      expect(component.prop_u16).to_be(65535, 'u16 max value check');
      /// #if IS_SAFETY_ENABLED
      expect(() => (component.prop_u16 = 65536)).to_throw(RangeError, 'u16 overflow check');
      /// #endif

      component.prop_i16 = -32768;
      expect(component.prop_i16).to_be(-32768, 'i16 min value check');
      /// #if IS_SAFETY_ENABLED
      expect(() => (component.prop_i16 = 32768)).to_throw(RangeError, 'i16 overflow check');
      /// #endif

      component.prop_u32 = 4294967295;
      expect(component.prop_u32).to_be(4294967295, 'u32 max value check');
      /// #if IS_SAFETY_ENABLED
      expect(() => (component.prop_u32 = 4294967296)).to_throw(RangeError, 'u32 overflow check');
      /// #endif

      component.prop_i32 = -2147483648;
      expect(component.prop_i32).to_be(-2147483648, 'i32 min value check');
      /// #if IS_SAFETY_ENABLED
      expect(() => (component.prop_i32 = 2147483648)).to_throw(RangeError, 'i32 overflow check');
      /// #endif

      component.prop_u64 = 0xffffffffffffffffn;
      expect(component.prop_u64).to_be(0xffffffffffffffffn, 'u64 max value check');
      /// #if IS_SAFETY_ENABLED
      expect(() => (component.prop_u64 = 0xffffffffffffffffn + 1n)).to_throw(RangeError, 'u64 overflow check');
      /// #endif

      component.prop_i64 = -0x8000000000000000n;
      /// #if IS_SAFETY_ENABLED
      expect(component.prop_i64).to_be(-0x8000000000000000n, 'i64 min value check');
      expect(() => (component.prop_i64 = 0x8000000000000000n)).to_throw(RangeError, 'i64 overflow check');
      /// #endif

      component.prop_f32 = 123.456;
      expect(component.prop_f32).to_be_close_to(123.456, 3, 'f32 precision check');
      /// #if IS_SAFETY_ENABLED
      expect(() => (component.prop_f32 = 'not a number')).to_throw(TypeError, 'f32 non-numeric safety check');
      /// #endif

      component.prop_f64 = 1.2345e-300;
      expect(component.prop_f64).to_be(1.2345e-300, 'f64 value match');

      component.prop_bool = true;
      expect(component.prop_bool).to_be(true, 'bool true check');
      component.prop_bool = false;
      expect(component.prop_bool).to_be(false, 'bool false check');
      /// #if IS_SAFETY_ENABLED
      expect(() => (component.prop_bool = 1)).to_throw(TypeError, 'bool strictness check');
      /// #endif
   });

   it('should support z_$hash and z_$equals for primitive components', async () => {
      const source_code = `\
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, f32, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class SimpleComponent {
   id!: t<u32>;
   value!: t<f32>;
}\
`;
      const temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
      const temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-native-prim-hash-'));
      await fs.mkdir(temp_src_dir, { recursive: true });
      const temp_src_file = path.join(temp_src_dir, 'prim_hash.ts');
      await fs.writeFile(temp_src_file, source_code, 'utf-8');
      const compiled_file_path = path.join(temp_out_dir, 'prim_hash.js');
      const project_root = await find_git_root(process.cwd()) ?? process.cwd();

      await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'native');
      const mod = await import(compiled_file_path);
      const SimpleComponent = mod.SimpleComponent;

      const c1 = new SimpleComponent();
      c1.id = 1;
      c1.value = 1.5;

      const c2 = new SimpleComponent();
      c2.id = 1;
      c2.value = 1.5;

      const c3 = new SimpleComponent();
      c3.id = 2;
      c3.value = 1.5;

      expect(c1.z_$equals(c2)).to_be(true, 'identical components should be equal');
      expect(c1.z_$hash()).to_be(c2.z_$hash(), 'identical components should have matching hashes');

      expect(c1.z_$equals(c3)).to_be(false, 'different components should not be equal');
      expect(c1.z_$hash()).not.to_be(c3.z_$hash(), 'different components should have different hashes');
   });
});