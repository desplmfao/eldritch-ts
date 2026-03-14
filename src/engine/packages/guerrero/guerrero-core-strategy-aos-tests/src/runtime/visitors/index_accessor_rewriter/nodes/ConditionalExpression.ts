'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/visitors/index_accessor_rewriter/nodes/ConditionalExpression.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';

import { SharedStruct, populate_shared_struct } from '@self/runtime/visitors/index_accessor_rewriter/shared';

export function make_test() {
   describe('index accessor rewriter - ConditionalExpression', () => {
      let allocator: IAllocator;
      let struct: SharedStruct;

      before_each(() => {
         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 128));
         struct = allocator.create(SharedStruct);

         populate_shared_struct(allocator, struct);
      });

      it('should rewrite access routed through a ternary', () => {
         const arr = true
            ? struct.prim_arr
            : struct.prim_arr;

         expect(arr[0]).to_be(10);

         arr[0] = 99;

         expect(struct.prim_arr[0]).to_be(99);
      });

      it('should rewrite multi-dimensional types routed through a ternary', () => {
         const arr = false
            ? struct.multi_arr
            : struct.multi_arr;

         expect(arr[0]![0]).to_be(1);

         arr[0]![0] = 99;

         expect(struct.multi_arr[0]![0]).to_be(99);
      });

      it('should rewrite ref arrays routed through a ternary', () => {
         const ref_arr = true
            ? struct.arr_of_refs
            : struct.arr_of_refs;

         expect(ref_arr[0]!.id).to_be(55);

         ref_arr[0]!.id = 99;

         expect(struct.arr_of_refs[0]!.id).to_be(99);
      });

      it('should rewrite deeply nested types routed through a ternary', () => {
         const m = true
            ? struct.complex_map
            : struct.complex_map;

         expect(m.get('key1')![0]!.id).to_be(555);

         m.get('key1')![0]!.id = 111;

         expect(struct.complex_map.get('key1')![0]!.id).to_be(111);
      });

      it('should rewrite blob access through ternary', () => {
         const b = true
            ? struct.simple_blob
            : struct.simple_blob;

         expect(b[0]).to_be(10);
         b[0] = 99;
         expect(struct.simple_blob[0]).to_be(99);
      });

      it('should rewrite map of blobs through ternary', () => {
         const m = true
            ? struct.map_blob
            : struct.map_blob;

         expect(m.get('blob_key')![0]).to_be(90);
         m.get('blob_key')![0] = 99;
         expect(struct.map_blob.get('blob_key')![0]).to_be(99);
      });
   });
}