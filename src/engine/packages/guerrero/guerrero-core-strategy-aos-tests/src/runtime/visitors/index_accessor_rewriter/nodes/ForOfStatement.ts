'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/visitors/index_accessor_rewriter/nodes/ForOfStatement.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';

import { SharedStruct, ConcreteA, populate_shared_struct } from '@self/runtime/visitors/index_accessor_rewriter/shared';

export function make_test() {
   describe('index accessor rewriter - ForOfStatement', () => {
      let allocator: IAllocator;
      let struct: SharedStruct;

      before_each(() => {
         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 128));
         struct = allocator.create(SharedStruct);

         populate_shared_struct(allocator, struct);
      });

      it('should infer through native array of arrays', () => {
         const arrays = [struct.prim_arr, struct.prim_arr];
         let sum = 0;

         for (const arr of arrays) {
            sum += arr[0]!;

            arr[0] = 99;
         }

         expect(sum).to_be(109); // what?
         expect(struct.prim_arr[0]).to_be(99);
      });

      it('should infer through multi_arr', () => {
         for (const sub_arr of struct.multi_arr) {
            expect(sub_arr[0]).to_be(1);

            sub_arr[0] = 99;
         }

         expect(struct.multi_arr[0]![0]).to_be(99);
      });

      it('should infer through fixed_of_dyn', () => {
         for (const sub_arr of struct.fixed_of_dyn) {
            if (sub_arr.length > 0) {
               expect(sub_arr[0]).to_be('x');

               sub_arr[0] = 'z';
            }
         }

         expect(struct.fixed_of_dyn[0]![0]).to_be('z');
      });

      it('should infer through dyn_of_fixed', () => {
         for (const sub_arr of struct.dyn_of_fixed) {
            expect(sub_arr[0]).to_be(5);

            sub_arr[0] = 99;
         }

         expect(struct.dyn_of_fixed[0]![0]).to_be(99);
      });

      it('should infer through abs_idx_arr', () => {
         const abs_arrays = [struct.abs_idx_arr.get(1)!];

         for (const abs_arr of abs_arrays) {
            expect((abs_arr[0] as ConcreteA).val).to_be_close_to(42, 2);

            (abs_arr[0] as ConcreteA).val = 99;
         }

         expect((struct.abs_idx_arr[1]![0] as ConcreteA).val).to_be_close_to(99, 2);
      });

      it('should infer through sets of arrays', () => {
         for (const arr of struct.complex_set) {
            expect(arr[0]).to_be(10);
            expect(arr[1]).to_be(20);

            arr[0] = 99;
         }

         const first_arr = [...struct.complex_set][0]!;
         expect(first_arr[0]).to_be(99);
      });

      it('should infer through map values', () => {
         for (const arr of struct.complex_map.values()) {
            expect(arr[0]!.id).to_be(555);

            arr[0]!.id = 111;
         }

         expect(struct.complex_map.get('key1')![0]!.id).to_be(111);
      });

      it('should infer through array of blobs', () => {
         for (const b of struct.arr_blob) {
            expect(b[0]).to_be(50);
            b[0] = 99;
         }

         expect(struct.arr_blob[0]![0]).to_be(99);
      });

      it('should infer through array of ref blobs', () => {
         for (const b of struct.arr_ref_blob) {
            expect(b![0]).to_be(70);
            b![0] = 99;
         }

         expect(struct.arr_ref_blob[0]![0]).to_be(99);
      });

      it('should infer through map of blobs', () => {
         for (const b of struct.map_blob.values()) {
            expect(b[0]).to_be(90);
            b[0] = 99;
         }

         expect(struct.map_blob.get('blob_key')![0]).to_be(99);
      });

      it('should infer through nested complex blob structure', () => {
         for (const m of struct.nested_blob_complex) {
            for (const b of m.values()) {
               expect(b[0]).to_be(130);
               b[0] = 99;
            }
         }

         expect(struct.nested_blob_complex[0]!.get('nested_key')![0]).to_be(99);
      });
   });
}