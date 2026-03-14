'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/visitors/index_accessor_rewriter/nodes/SequenceExpression.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';

import { SharedStruct, populate_shared_struct } from '@self/runtime/visitors/index_accessor_rewriter/shared';

export function make_test() {
   describe('index accessor rewriter - SequenceExpression', () => {
      let allocator: IAllocator;
      let struct: SharedStruct;

      before_each(() => {
         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 128));
         struct = allocator.create(SharedStruct);

         populate_shared_struct(allocator, struct);
      });

      it('should rewrite types passed through sequence expressions', () => {
         // @ts-expect-error
         const arr = (1, 2, struct.prim_arr);

         expect(arr[0]).to_be(10);

         // @ts-expect-error
         (0, arr)[0] = 99;

         expect(struct.prim_arr[0]).to_be(99);
      });

      it('should rewrite struct_arr through sequences', () => {
         // @ts-expect-error
         const arr = (false, true, struct.struct_arr);

         expect(arr[0]!.id).to_be(99);

         arr[0]!.id = 88;
         expect(struct.struct_arr[0]!.id).to_be(88);
      });

      it('should rewrite deeply nested types through sequences', () => {
         // @ts-expect-error
         const m = (1, 2, struct.complex_map);

         expect(m.get('key1')![0]!.id).to_be(555);

         // @ts-expect-error
         (0, m).get('key1')![0]!.id = 111;

         expect(struct.complex_map.get('key1')![0]!.id).to_be(111);
      });

      it('should rewrite blob access through sequences', () => {
         // @ts-expect-error
         const b = (1, struct.simple_blob);

         expect(b[0]).to_be(10);

         // @ts-expect-error
         (0, b)[0] = 99;

         expect(struct.simple_blob[0]).to_be(99);
      });
   });
}