'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/codegen/e2e_view_inspector.ts
 */

import { describe, it, expect, after_all, before_each } from '@eldritch-engine/test/index';

import { promises as fs } from 'node:fs';
import { default as path } from 'node:path';
import { default as os } from 'node:os';

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { base_config } from '@eldritch-engine/builder-core/index';
import { compile_single_file_for_test } from '@eldritch-engine/builder-core/compile_tests';

import { find_git_root } from '@eldritch-engine/utils/misc';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import { LITTLE_ENDIAN } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { ViewInspectorAos } from '@eldritch-engine/guerrero-core-strategy-aos/inspector/index';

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

   describe('codegen e2e - view inspector', () => {
      const source_code = `\
import { Reflectable, ReflectProperty } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { u32, bool, str, blob, fixed_arr, arr, map, sparseset, abstract_indexed_arr, t } from '@eldritch-engine/type-utils/guerrero/markers';

export enum TestEnum {
   A = 1,
   B = 5,
}

@Reflectable()
export class NestedData {
   id!: t<u32> = 99;
   tag!: t<str> = 'default_tag';
}

@Reflectable()
export abstract class Shape {}

@Reflectable()
export class Box extends Shape {
   width!: t<u32>;
}

@Reflectable()
export class Sphere extends Shape {
   radius!: t<u32>;
}

@Reflectable()
export class InspectorTestComponent {
   id!: t<u32>;
   
   @ReflectProperty({ bits: 1 })
   is_active!: t<bool>;

   @ReflectProperty({ bits: 7 })
   value!: t<u32>;

   nested_struct!: t<NestedData>;
   vector!: t<fixed_arr<str, 2>>;
   dynamic_tags!: t<arr<str>>;
   data_map!: t<map<str, NestedData>>;
   entity_set!: t<sparseset>;
   optional_value?: t<u32>;
   status!: t<TestEnum>;
   binary_data!: t<blob>;
   
   collider!: Shape;

   shape_list!: t<arr<Shape>>;
   optimized_storage!: t<abstract_indexed_arr<Shape[]>>;
}
`;

      let GeneratedComponent: any;
      let GeneratedNestedComponent: any;
      let GeneratedBox: any;
      let GeneratedSphere: any;
      let allocator: IAllocator;
      let temp_allocator: IAllocator;
      let component: any;
      let temp_src_dir: string;
      let temp_out_dir: string;

      before_each(async () => {
         temp_src_dir = path.join(import.meta.dir, '../../src/__generated__');
         temp_out_dir = await fs.mkdtemp(path.join(os.tmpdir(), 'eldritch-test-codegen-inspector-'));
         temp_dirs_to_clean.push(temp_out_dir);

         await fs.mkdir(temp_src_dir, { recursive: true });
         const temp_src_file = path.join(temp_src_dir, 'components.ts');
         await fs.writeFile(temp_src_file, source_code, 'utf-8');

         const compiled_file_path = path.join(temp_out_dir, 'components.js');
         const project_root = (await find_git_root(process.cwd())) || process.cwd();

         await compile_single_file_for_test(temp_src_file, compiled_file_path, project_root, base_config, 'aos');

         const generated_module = await import(compiled_file_path);
         GeneratedComponent = generated_module.InspectorTestComponent;
         GeneratedNestedComponent = generated_module.NestedData;
         GeneratedBox = generated_module.Box;
         GeneratedSphere = generated_module.Sphere;

         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 128));
         temp_allocator = new TlsfAllocator(new ArrayBuffer(1024 * 128));
         const ptr = allocator.allocate(GeneratedComponent.z_$schema.total_size, GeneratedComponent);
         component = new GeneratedComponent(allocator.buffer, ptr, allocator);
      });

      const create_source_nested = (id: number, tag: string) => {
         const temp_buffer = new ArrayBuffer(GeneratedNestedComponent.z_$schema.total_size);
         const view = new GeneratedNestedComponent(temp_buffer, 0, temp_allocator);

         view.id = id;
         view.tag = tag;

         return view;
      };

      /// #if RUNTIME_GUERRERO_DEBUG_SCHEMA
      it('should inspect a complex component and return a correct data tree', () => {
         component.id = 123;
         component.is_active = true;
         component.value = 64;
         component.nested_struct = create_source_nested(999, 'nested');
         component.vector.set(0, 'fixed_a');
         component.vector.set(1, 'fixed_b');
         component.dynamic_tags.push('dyn_a', 'dyn_b');
         component.data_map.set('item1', create_source_nested(101, 'map_item1'));
         component.entity_set.add(42);
         component.entity_set.add(1337);
         component.optional_value = null;
         component.status = 5;
         component.binary_data = new Uint8Array([0xCA, 0xFE, 0xBA, 0xBE]);

         const box = new GeneratedBox(temp_allocator.buffer, 0, temp_allocator);
         box.width = 100;
         component.collider = box;

         const inspector = new ViewInspectorAos();
         const inspected = inspector.inspect(allocator, allocator.buffer, component.z_$byte_offset, GeneratedComponent.z_$schema);

         expect(inspected.name).to_be('InspectorTestComponent', 'root node name');
         expect(inspected.type).to_be('InspectorTestComponent', 'root node type');

         const id_node = inspected.children!.find(c => c.name === 'id');
         expect(id_node?.value).to_be(123, 'id property value');

         const is_active_node = inspected.children!.find(c => c.name === 'is_active');
         expect(is_active_node?.value).to_be(true, 'bitfield flag_a value');

         const value_node = inspected.children!.find(c => c.name === 'value');
         expect(value_node?.value).to_be(64, 'bitfield multi-bit value');

         const nested_node = inspected.children!.find(c => c.name === 'nested_struct');
         expect(nested_node?.type).to_be('NestedData', 'nested struct type string');
         expect(nested_node?.children?.find(c => c.name === 'id')?.value).to_be(999, 'nested struct member value');

         const vector_node = inspected.children!.find(c => c.name === 'vector');
         expect(vector_node?.children?.[0]?.name).to_be('[0]', 'fixed array index node name');

         const tags_node = inspected.children!.find(c => c.name === 'dynamic_tags');
         expect(tags_node?.children?.find(c => c.name === 'length')?.value).to_be(2, 'dynamic array length property');

         const status_node = inspected.children!.find(c => c.name === 'status');
         expect(status_node?.value).to_be('B (5)', 'enum formatted string value');

         const collider_node = inspected.children!.find(c => c.name === 'collider');
         expect(collider_node?.type).to_be('Shape', 'abstract base type');
         expect(collider_node?.children?.[0]?.name).to_be('Box', 'concrete class name');
         expect(collider_node?.children?.[0]?.children?.find(c => c.name === 'width')?.value).to_be(100);
      });

      it('should inspect standard polymorphic arrays (arr<Abstract>) correctly', () => {
         const box_ptr = temp_allocator.allocate(GeneratedBox.z_$schema.total_size);
         const box = new GeneratedBox(temp_allocator.buffer, box_ptr, temp_allocator);
         box.width = 50;

         const sphere_ptr = temp_allocator.allocate(GeneratedSphere.z_$schema.total_size);
         const sphere = new GeneratedSphere(temp_allocator.buffer, sphere_ptr, temp_allocator);
         sphere.radius = 25;

         component.shape_list.push(box);
         component.shape_list.push(sphere);

         const inspector = new ViewInspectorAos();
         const inspected = inspector.inspect(allocator, allocator.buffer, component.z_$byte_offset, GeneratedComponent.z_$schema);

         const list_node = inspected.children!.find(c => c.name === 'shape_list')!;
         expect(list_node.children?.length).to_be_greater_than(3, 'should include header props and elements');

         const el0 = list_node.children!.find(c => c.name === '[0]')!;
         expect(el0.children?.[0]?.name).to_be('Box', 'element 0 should resolve to Box');
         expect(el0.children?.[0]?.children?.find(c => c.name === 'width')?.value).to_be(50);

         const el1 = list_node.children!.find(c => c.name === '[1]')!;
         expect(el1.children?.[0]?.name).to_be('Sphere', 'element 1 should resolve to Sphere');
         expect(el1.children?.[0]?.children?.find(c => c.name === 'radius')?.value).to_be(25);
      });

      it('should inspect abstract_indexed_arr correctly using index as discriminant', () => {
         const box_array = component.optimized_storage.emplace(1);
         box_array.push({ width: 1000 });

         const sphere_array = component.optimized_storage.emplace(2);
         sphere_array.push({ radius: 500 });

         const inspector = new ViewInspectorAos();
         const inspected = inspector.inspect(allocator, allocator.buffer, component.z_$byte_offset, GeneratedComponent.z_$schema);

         const storage_node = inspected.children!.find(c => c.name === 'optimized_storage')!;

         const box_slot_node = storage_node.children!.find(c => c.name === '[1]')!;
         expect(box_slot_node.children?.[0]?.name).to_be('Box', 'indexed slot 1 must be interpreted as Box');

         const box_list_node = box_slot_node.children?.[0];
         const box_instance = box_list_node?.children?.find(c => c.name === '[0]');
         expect(box_instance?.children?.find(c => c.name === 'width')?.value).to_be(1000);

         const sphere_slot_node = storage_node.children!.find(c => c.name === '[2]')!;
         expect(sphere_slot_node.children?.[0]?.name).to_be('Sphere', 'indexed slot 2 must be interpreted as Sphere');
      });
      /// #endif

      /// #if RUNTIME_GUERRERO_DEBUG_SCHEMA && IS_SAFETY_ENABLED
      it('should report error nodes for corrupt abstract type ids', () => {
         const bad_ptr = allocator.allocate(10);
         const view = new DataView(allocator.buffer);
         view.setUint16(bad_ptr, 9999, LITTLE_ENDIAN);

         const prop = GeneratedComponent.z_$schema.properties.find((p: any) => p.property_key === 'collider');
         view.setUint32(component.z_$byte_offset + prop.offset, bad_ptr, LITTLE_ENDIAN);

         const inspector = new ViewInspectorAos();
         const inspected = inspector.inspect(allocator, allocator.buffer, component.z_$byte_offset, GeneratedComponent.z_$schema);

         const collider_node = inspected.children!.find(c => c.name === 'collider')!;
         const error_node = collider_node.children?.[0];

         expect(error_node?.is_error).to_be(true);
         expect(error_node?.error_message).to_contain('unknown type id 9999');
      });
      /// #endif
   });
}