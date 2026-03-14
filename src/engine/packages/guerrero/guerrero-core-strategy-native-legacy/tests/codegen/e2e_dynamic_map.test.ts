'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/tests/codegen/e2e_dynamic_map.test.ts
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
         // await fs.rm(dir, { recursive: true, force: true });
      } catch (e) {
         // ignore
      }
   }
});

describe('codegen e2e - native strategy dynamic maps', () => {
   const source_code = `\
import { Reflectable, ReflectProperty } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, u16, f64, str, map, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class NestedComponent {
   id!: t<u32>;
   name!: t<str>;
}

@Reflectable()
export class MapComponent {
   @ReflectProperty({ use_deep_equality: true })
   string_map!: t<map<str, str>>;
   
   @ReflectProperty({ use_deep_equality: true })
   primitive_map!: t<map<u32, f64>>;

   @ReflectProperty({ use_deep_equality: true })
   string_to_struct_map!: t<map<str, NestedComponent>>;
   
   @ReflectProperty({ use_deep_equality: true })
   primitive_to_string_map!: t<map<u16, str>>;
   
   @ReflectProperty({ use_deep_equality: true })
   inventory_by_category!: t<map<str, u32[]>>;
}\
`;

   let GeneratedMapComponent: any;
   let GeneratedNestedComponent: any;
   let component: any;
   let temp_src_dir: string;
   let temp_out_dir: string;

   before_each(async () => {
      temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
      temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-native-map-'));
      temp_dirs_to_clean.push(temp_out_dir);

      await fs.mkdir(temp_src_dir, { recursive: true });
      const temp_src_file = path.join(temp_src_dir, 'components.ts');
      await fs.writeFile(temp_src_file, source_code, 'utf-8');

      const compiled_file_path = path.join(temp_out_dir, 'components.js');
      const project_root = (await find_git_root(process.cwd())) ?? process.cwd();

      await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'native');

      const generated_module = await import(compiled_file_path);
      GeneratedMapComponent = generated_module.MapComponent;
      GeneratedNestedComponent = generated_module.NestedComponent;
      component = new GeneratedMapComponent();
   });

   after_each(async () => {
      // await fs.rm(temp_src_dir, { recursive: true, force: true });
   });

   const create_source_nested = (id: number, name: string) => {
      const view = new GeneratedNestedComponent();
      view.id = id;
      view.name = name;
      return view;
   };

   it('should generate functional classes and handle all map types', () => {
      expect(component).to_be_defined('component instance check');

      component.string_map.set('key1', 'value1');
      component.string_map.set('key2', 'value2');
      expect(component.string_map.size).to_be(2, 'string map size');
      expect(component.string_map.get('key1')).to_be('value1', 'string map lookup');
      expect(component.string_map.has('key2')).to_be(true, 'string map existence check');
      component.string_map.delete('key1');
      expect(component.string_map.has('key1')).to_be(false, 'string map exclusion check');

      component.primitive_map.set(100, 1.23);
      component.primitive_map.set(200, 4.56);
      expect(component.primitive_map.size).to_be(2, 'primitive map size');
      expect(component.primitive_map.get(200)).to_be_close_to(4.56, 2, 'primitive map lookup');

      const nested_view = create_source_nested(101, 'alpha');
      component.string_to_struct_map.set('nested1', nested_view);
      expect(component.string_to_struct_map.size).to_be(1, 'struct map size');
      const retrieved_nested = component.string_to_struct_map.get('nested1');
      expect(retrieved_nested.id).to_be(101, 'struct map member id lookup');
      expect(retrieved_nested.name).to_be('alpha', 'struct map member name lookup');

      component.primitive_to_string_map.set(50, 'fifty');
      expect(component.primitive_to_string_map.get(50)).to_be('fifty', 'u16-str map lookup');

      component.inventory_by_category.set('potions', [10, 20]);
      expect(component.inventory_by_category.get('potions').length).to_be(2, 'str-arr map value length');
      expect(component.inventory_by_category.get('potions')[1]).to_be(20, 'str-arr map inner lookup');
      component.inventory_by_category.get('potions').push(30);
      expect(component.inventory_by_category.get('potions')).to_equal([10, 20, 30], 'str-arr map value iterator check');
   });

   it('z_$copy_from() should perform a deep copy of all data', () => {
      const source_component = new GeneratedMapComponent();
      const nested = create_source_nested(999, 'src name');

      source_component.string_map.set('src_key', 'src_val');
      source_component.primitive_map.set(99, 9.9);
      source_component.string_to_struct_map.set('src_nested', nested);
      source_component.inventory_by_category.set('weapons', [1, 2, 3]);

      component.z_$copy_from(source_component);

      expect(component.string_map.get('src_key')).to_be('src_val', 'deep copy: string map');
      expect(component.primitive_map.get(99)).to_be(9.9, 'deep copy: primitive map');
      const copied_nested = component.string_to_struct_map.get('src_nested');
      expect(copied_nested.id).to_be(999, 'deep copy: nested id');
      expect(copied_nested.name).to_be('src name', 'deep copy: nested name');
      expect(component.inventory_by_category.get('weapons')).to_equal([1, 2, 3], 'deep copy: nested array');

      source_component.string_map.set('src_key', 'modified');
      source_component.primitive_map.set(99, 8.8);
      nested.name = 'modified name';
      source_component.inventory_by_category.get('weapons').push(4);

      expect(component.string_map.get('src_key')).to_be('src_val', 'persistence check: string map');
      expect(component.primitive_map.get(99)).to_be(9.9, 'persistence check: primitive map');
      expect(component.string_to_struct_map.get('src_nested').name).to_be('src name', 'persistence check: nested name');
      expect(component.inventory_by_category.get('weapons')).to_equal([1, 2, 3], 'persistence check: nested array');
   });

   it('should support z_$hash and z_$equals for dynamic maps', () => {
      const m1 = new GeneratedMapComponent();
      m1.primitive_map.set(1, 10.5);

      const m2 = new GeneratedMapComponent();
      m2.primitive_map.set(1, 10.5);

      const m3 = new GeneratedMapComponent();
      m3.primitive_map.set(2, 10.5); // different key

      expect(m1.z_$equals(m2)).to_be(true, 'matching maps equal');
      expect(m1.z_$hash()).to_be(m2.z_$hash(), 'matching maps same hash');

      expect(m1.z_$equals(m3)).to_be(false, 'different keys inequality');
   });
});