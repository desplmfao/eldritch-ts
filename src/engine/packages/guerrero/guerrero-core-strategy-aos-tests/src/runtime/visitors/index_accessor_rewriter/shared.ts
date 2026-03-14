'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/visitors/index_accessor_rewriter/shared.ts
 */

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';
import type { u8, u32, f32, str, fixed_arr, arr, abstract_indexed_arr, ref, map, set, blob, t } from '@eldritch-engine/type-utils/guerrero/markers';
import { Struct } from '@eldritch-engine/type-utils/guerrero/struct';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import { DynamicBlob } from '@eldritch-engine/guerrero-core-strategy-aos/runtime/skeletons/dynamic/dynamic-blob';

export type Res<T> = T & { z_$tddi: true; };

@Reflectable()
export abstract class AbstractBase extends Struct {
   abstract get val(): number;
   abstract set val(v: number);
}

@Reflectable()
export class ConcreteA extends AbstractBase {
   x!: t<f32>;

   get val() {
      return this.x;
   }

   set val(v: number) {
      this.x = v;
   }
}

@Reflectable()
export class NestedStruct extends Struct {
   id!: t<u32>;
}

@Reflectable()
export class SharedStruct extends Struct {
   prim_arr!: t<u32[]>;
   str_arr!: t<str[]>;
   fixed_arr_prim!: t<fixed_arr<u32, 4>>;

   multi_arr!: t<u32[][]>;
   fixed_of_dyn!: t<fixed_arr<str[], 2>>;
   dyn_of_fixed!: t<arr<fixed_arr<u8, 4>>>;

   struct_arr!: t<NestedStruct[]>;
   abs_idx_arr!: t<abstract_indexed_arr<AbstractBase[]>>;

   dummy_target_arr!: t<u32[]>;
   ref_to_arr!: t<ref<u32[]>>;
   arr_of_refs!: t<arr<ref<NestedStruct>>>;

   complex_map!: t<map<str, ref<NestedStruct>[]>>;
   complex_set!: t<set<u32[]>>;
   complex_arr!: t<arr<map<str, u32[]>>>;

   simple_blob!: t<blob<u8>>;
   ref_blob!: t<ref<blob<u8>>>;
   arr_blob!: t<arr<blob<u8>>>;
   arr_ref_blob!: t<arr<ref<blob<u8>>>>;
   map_blob!: t<map<str, blob<u8>>>;
   set_blob!: t<set<blob<u8>>>;
   nested_blob_complex!: t<arr<map<str, blob<u8>>>>;
}

export function populate_shared_struct(
   allocator: IAllocator,
   //
   struct: SharedStruct
) {
   struct.prim_arr.push(10, 20);
   struct.str_arr.push('a', 'b');

   struct.fixed_arr_prim[0] = 100;
   struct.fixed_arr_prim[1] = 200;

   const multi_sub = struct.multi_arr.emplace(0);
   multi_sub.push(1, 2);

   struct.fixed_of_dyn.get(0)!.push('x', 'y');

   const dyn_fixed_sub = struct.dyn_of_fixed.emplace(0);
   dyn_fixed_sub[0] = 5;

   const nested = struct.struct_arr.emplace(0);
   nested.id = 99;

   const abs_arr = struct.abs_idx_arr.emplace(1);
   const conc = abs_arr.emplace(0, ConcreteA) as ConcreteA;
   conc.x = 42;

   struct.dummy_target_arr.push(77, 88);
   struct.ref_to_arr = struct.dummy_target_arr;

   const s_ref = allocator.create(NestedStruct);
   s_ref.id = 55;
   struct.arr_of_refs.push(s_ref);

   const c_map_arr = struct.complex_map.emplace('key1');
   const ref_ns = allocator.create(NestedStruct);
   ref_ns.id = 555;
   c_map_arr.push(ref_ns);

   struct.complex_set.add([10, 20] as unknown as any);

   const c_arr_map = struct.complex_arr.emplace(0);
   const c_arr_map_arr = c_arr_map.emplace('key2');
   c_arr_map_arr.push(999);

   struct.simple_blob.set(new Uint8Array([10, 20]));

   const b1 = allocator.create(DynamicBlob, Uint8Array);
   b1.set(new Uint8Array([30, 40]));
   struct.ref_blob = b1;

   const b2 = struct.arr_blob.emplace();
   b2.set(new Uint8Array([50, 60]));

   const b3 = allocator.create(DynamicBlob, Uint8Array);
   b3.set(new Uint8Array([70, 80]));
   struct.arr_ref_blob.push(b3);

   const b4 = struct.map_blob.emplace('blob_key');
   b4.set(new Uint8Array([90, 100]));

   const b5 = allocator.create(DynamicBlob, Uint8Array);
   b5.set(new Uint8Array([110, 120]));
   struct.set_blob.add(b5);

   const nested_map = struct.nested_blob_complex.emplace();
   const b6 = nested_map.emplace('nested_key');
   b6.set(new Uint8Array([130, 140]));
}