'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/visitors/index_accessor_rewriter/nodes/AwaitExpression.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';

import { SharedStruct, populate_shared_struct } from '@self/runtime/visitors/index_accessor_rewriter/shared';

export function make_test() {
   describe('index accessor rewriter - AwaitExpression', () => {
      let allocator: IAllocator;
      let struct: SharedStruct;

      before_each(() => {
         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 128));
         struct = allocator.create(SharedStruct);

         populate_shared_struct(allocator, struct);
      });

      it('should infer type through await Promise.resolve', async () => {
         const get_arr = async () => struct.prim_arr;
         const arr = await get_arr();

         expect(arr[0]).to_be(10);
         arr[0] = 99;
         expect(struct.prim_arr[0]).to_be(99);
      });

      it('should infer nested struct arrays through await', async () => {
         const get_structs = async () => struct.struct_arr;
         const arr = await get_structs();

         expect(arr[0]!.id).to_be(99);
         arr[0]!.id = 88;
         expect(struct.struct_arr[0]!.id).to_be(88);
      });

      it('should infer multidimensional arrays through await', async () => {
         const get_multi = async () => struct.multi_arr;
         const arr = await get_multi();

         expect(arr[0]![0]).to_be(1);
         arr[0]![0] = 99;
         expect(struct.multi_arr[0]![0]).to_be(99);
      });

      it('should infer deeply nested types through await', async () => {
         const get_map = async () => struct.complex_map;
         const m = await get_map();

         expect(m.get('key1')![0]!.id).to_be(555);
         m.get('key1')![0]!.id = 111;
         expect(struct.complex_map.get('key1')![0]!.id).to_be(111);
      });

      it('should infer blob types through await', async () => {
         const get_blob = async () => struct.simple_blob;
         const b = await get_blob();

         expect(b[0]).to_be(10);
         b[0] = 99;
         expect(struct.simple_blob[0]).to_be(99);
      });

      it('should infer ref<blob> through await', async () => {
         const get_ref = async () => struct.ref_blob;
         const ref = await get_ref();

         expect(ref![0]).to_be(30);
         ref![0] = 99;
         expect(struct.ref_blob![0]).to_be(99);
      });
   });
}