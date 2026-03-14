'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/visitors/index_accessor_rewriter/nodes/Functions.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';

import { SharedStruct, populate_shared_struct } from '@self/runtime/visitors/index_accessor_rewriter/shared';

export function make_test() {
   describe('index accessor rewriter - Functions', () => {
      let allocator: IAllocator;
      let struct: SharedStruct;

      before_each(() => {
         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 128));
         struct = allocator.create(SharedStruct);

         populate_shared_struct(allocator, struct);
      });

      it('should rewrite access to arrays passed as arguments', () => {
         const modify = (
            arr: typeof struct.prim_arr
         ) => {
            arr[0] = 99;

            return arr[0];
         };

         expect(modify(struct.prim_arr)).to_be(99);
         expect(struct.prim_arr[0]).to_be(99);
      });

      it('should rewrite access to multidimensional arrays passed as arguments', () => {
         const modify = (
            arr: typeof struct.multi_arr
         ) => {
            arr[0]![0] = 99;
         };

         modify(struct.multi_arr);
         expect(struct.multi_arr[0]![0]).to_be(99);
      });

      it('should rewrite access captured inside an arrow function closure', () => {
         const action = () => {
            struct.str_arr[0] = 'z';

            return struct.str_arr[0];
         };

         expect(action()).to_be('z');
         expect(struct.str_arr[0]).to_be('z');
      });

      it('should rewrite access to ref arrays passed as arguments', () => {
         const update_ref = (
            refs: typeof struct.arr_of_refs
         ) => {
            refs[0]!.id = 88;
         };

         update_ref(struct.arr_of_refs);
         expect(struct.arr_of_refs[0]!.id).to_be(88);
      });

      it('should rewrite access to deeply nested types passed as arguments', () => {
         const modify = (
            m: typeof struct.complex_map
         ) => {
            m.get('key1')![0]!.id = 111;

            return m.get('key1')![0]!.id;
         };

         expect(modify(struct.complex_map)).to_be(111);
         expect(struct.complex_map.get('key1')![0]!.id).to_be(111);
      });

      it('should rewrite access to blobs passed as arguments', () => {
         const modify = (
            b: typeof struct.simple_blob
         ) => {
            b[0] = 99;

            return b[0];
         };

         expect(modify(struct.simple_blob)).to_be(99);
         expect(struct.simple_blob[0]).to_be(99);
      });

      it('should rewrite access to ref blobs passed as arguments', () => {
         const modify = (
            b: typeof struct.ref_blob
         ) => {
            b![0] = 99;
         };

         modify(struct.ref_blob);
         expect(struct.ref_blob![0]).to_be(99);
      });
   });
}