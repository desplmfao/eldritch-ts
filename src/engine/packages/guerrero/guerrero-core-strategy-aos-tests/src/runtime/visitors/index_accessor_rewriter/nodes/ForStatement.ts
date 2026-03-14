'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/visitors/index_accessor_rewriter/nodes/ForStatement.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';

import { SharedStruct, populate_shared_struct } from '@self/runtime/visitors/index_accessor_rewriter/shared';

export function make_test() {
   describe('index accessor rewriter - ForStatement', () => {
      let allocator: IAllocator;
      let struct: SharedStruct;

      before_each(() => {
         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 128));
         struct = allocator.create(SharedStruct);

         populate_shared_struct(allocator, struct);
      });

      it('should rewrite prim_arr and str_arr', () => {
         for (let i = 0; i < struct.prim_arr.length; i++) {
            if (i === 0) {
               expect(struct.prim_arr[i]).to_be(10);

               struct.prim_arr[i] = 99;
            }
         }

         expect(struct.prim_arr[0]).to_be(99);

         for (let i = 0; i < struct.str_arr.length; i++) {
            if (i === 0) {
               expect(struct.str_arr[i]).to_be('a');

               struct.str_arr[i] = 'z';
            }
         }

         expect(struct.str_arr[0]).to_be('z');
      });

      it('should rewrite fixed_arr_prim and multi_arr', () => {
         for (let i = 0; i < struct.fixed_arr_prim.length; i++) {
            if (i === 0) {
               expect(struct.fixed_arr_prim[i]).to_be(100);

               struct.fixed_arr_prim[i] = 999;
            }
         }

         expect(struct.fixed_arr_prim[0]).to_be(999);

         for (let i = 0; i < struct.multi_arr.length; i++) {
            expect(struct.multi_arr[i]![0]).to_be(1);

            struct.multi_arr[i]![0] = 99;
         }

         expect(struct.multi_arr[0]![0]).to_be(99);
      });

      it('should rewrite ref_to_arr and struct_arr', () => {
         for (let i = 0; i < 1; i++) {
            expect(struct.ref_to_arr![i]).to_be(77);
            struct.ref_to_arr![i] = 99;

            expect(struct.struct_arr[i]!.id).to_be(99);
            struct.struct_arr[i]!.id = 88;
         }

         expect(struct.dummy_target_arr[0]).to_be(99);
         expect(struct.struct_arr[0]!.id).to_be(88);
      });

      it('should rewrite array access inside maps inside arrays', () => {
         for (let i = 0; i < struct.complex_arr.length; i++) {
            const inner_map = struct.complex_arr[i]!;

            expect(inner_map.get('key2')![0]).to_be(999);

            inner_map.get('key2')![0] = 111;
         }

         expect(struct.complex_arr[0]!.get('key2')![0]).to_be(111);
      });

      it('should rewrite simple blob access', () => {
         for (let i = 0; i < struct.simple_blob.length; i++) {
            if (i === 0) {
               expect(struct.simple_blob[i]).to_be(10);

               struct.simple_blob[i] = 99;
            }
         }

         expect(struct.simple_blob[0]).to_be(99);
      });

      it('should rewrite array of blobs access', () => {
         for (let i = 0; i < struct.arr_blob.length; i++) {
            expect(struct.arr_blob[i]![0]).to_be(50);

            struct.arr_blob[i]![0] = 99;
         }

         expect(struct.arr_blob[0]![0]).to_be(99);
      });
   });
}