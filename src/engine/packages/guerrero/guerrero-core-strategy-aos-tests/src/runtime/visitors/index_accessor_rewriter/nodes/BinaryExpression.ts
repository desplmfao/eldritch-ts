'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/visitors/index_accessor_rewriter/nodes/BinaryExpression.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';

import { SharedStruct, populate_shared_struct } from '@self/runtime/visitors/index_accessor_rewriter/shared';

export function make_test() {
   describe('index accessor rewriter - BinaryExpression', () => {
      let allocator: IAllocator;
      let struct: SharedStruct;

      before_each(() => {
         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 128));
         struct = allocator.create(SharedStruct);

         populate_shared_struct(allocator, struct);
      });

      it('should rewrite arrays routed through || operator', () => {
         const arr = false
            || struct.prim_arr;

         expect(arr[0]).to_be(10);

         arr[0] = 99;

         expect(struct.prim_arr[0]).to_be(99);
      });

      it('should rewrite arrays routed through && operator', () => {
         const arr = true
            && struct.str_arr;

         expect(arr[0]).to_be('a');

         arr[0] = 'z';

         expect(struct.str_arr[0]).to_be('z');
      });

      it('should rewrite arrays routed through ?? operator', () => {
         // @ts-expect-error
         const arr = null
            ?? struct.multi_arr;

         expect(arr[0]![0]).to_be(1);

         arr[0]![0] = 99;

         expect(struct.multi_arr[0]![0]).to_be(99);
      });

      it('should rewrite deeply nested arrays routed through binary operators', () => {
         const m = false
            || struct.complex_map;

         expect(m.get('key1')![0]!.id).to_be(555);

         m.get('key1')![0]!.id = 111;

         expect(struct.complex_map.get('key1')![0]!.id).to_be(111);
      });

      it('should rewrite blob access through logical operators', () => {
         const b = false
            || struct.simple_blob;

         expect(b[0]).to_be(10);
         b[0] = 99;
         expect(struct.simple_blob[0]).to_be(99);
      });

      it('should rewrite nested blob access through logical operators', () => {
         const arr = true
            && struct.arr_blob;

         expect(arr[0]![0]).to_be(50);
         arr[0]![0] = 99;
         expect(struct.arr_blob[0]![0]).to_be(99);
      });
   });
}