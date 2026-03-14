'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/visitors/index_accessor_rewriter/nodes/VariableDeclarator.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';

import { SharedStruct, ConcreteA, populate_shared_struct } from '@self/runtime/visitors/index_accessor_rewriter/shared';

export function make_test() {
   describe('index accessor rewriter - VariableDeclarator', () => {
      let allocator: IAllocator;
      let struct: SharedStruct;

      before_each(() => {
         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 128));
         struct = allocator.create(SharedStruct);

         populate_shared_struct(allocator, struct);
      });

      it('should rewrite direct variable aliases', () => {
         const alias = struct.fixed_arr_prim;
         expect(alias[0]).to_be(100);
         alias[0] = 999;
         expect(struct.fixed_arr_prim[0]).to_be(999);
      });

      it('should rewrite destructured object properties', () => {
         const { str_arr, multi_arr } = struct;

         expect(str_arr[0]).to_be('a');
         str_arr[0] = 'z';
         expect(struct.str_arr[0]).to_be('z');

         expect(multi_arr[0]![0]).to_be(1);
         multi_arr[0]![0] = 99;
         expect(struct.multi_arr[0]![0]).to_be(99);
      });

      it('should rewrite deeply destructured array access', () => {
         const { struct_arr, abs_idx_arr } = struct;

         expect(struct_arr[0]!.id).to_be(99);
         struct_arr[0]!.id = 88;
         expect(struct.struct_arr[0]!.id).to_be(88);

         const conc = abs_idx_arr[1]![0] as ConcreteA;
         expect(conc.val).to_be_close_to(42, 2);
         conc.val = 99;
         expect((struct.abs_idx_arr[1]![0] as ConcreteA).val).to_be_close_to(99, 2);
      });

      it('should track variables declared in a multi-declaration statement', () => {
         const a = 1,
            b = struct.dyn_of_fixed,
            c = 2;

         expect(b[0]![0]).to_be(5);
         b[0]![0] = 99;
         expect(struct.dyn_of_fixed[0]![0]).to_be(99);
      });

      it('should rewrite destructured deeply nested access', () => {
         const { complex_arr } = struct;

         expect(complex_arr[0]!.get('key2')![0]).to_be(999);
         complex_arr[0]!.get('key2')![0] = 111;
         expect(struct.complex_arr[0]!.get('key2')![0]).to_be(111);
      });

      it('should rewrite destructured blob', () => {
         const { simple_blob } = struct;

         expect(simple_blob[0]).to_be(10);
         simple_blob[0] = 99;
         expect(struct.simple_blob[0]).to_be(99);
      });

      it('should rewrite destructured map with blob values', () => {
         const { map_blob } = struct;

         expect(map_blob.get('blob_key')![0]).to_be(90);
         map_blob.get('blob_key')![0] = 99;
         expect(struct.map_blob.get('blob_key')![0]).to_be(99);
      });
   });
}