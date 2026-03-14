'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/visitors/index_accessor_rewriter/nodes/ForInStatement.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';

import { SharedStruct, populate_shared_struct } from '@self/runtime/visitors/index_accessor_rewriter/shared';

export function make_test() {
   describe('index accessor rewriter - ForInStatement', () => {
      let allocator: IAllocator;
      let struct: SharedStruct;

      before_each(() => {
         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 128));
         struct = allocator.create(SharedStruct);

         populate_shared_struct(allocator, struct);
      });

      it('should rewrite prim_arr access', () => {
         const indices = [0, 1];
         let sum = 0;

         for (const i in indices) {
            sum += struct.prim_arr[i as unknown as number]!;

            struct.prim_arr[i as unknown as number] = 99;
         }

         expect(sum).to_be(30);
         expect(struct.prim_arr[0]).to_be(99);
      });

      it('should rewrite str_arr access', () => {
         const indices = [0];

         for (const i in indices) {
            expect(struct.str_arr[i as unknown as number]).to_be('a');

            struct.str_arr[i as unknown as number] = 'z';
         }

         expect(struct.str_arr[0]).to_be('z');
      });

      it('should rewrite arr_of_refs access', () => {
         const indices = [0];

         for (const i in indices) {
            expect(struct.arr_of_refs[i as unknown as number]!.id).to_be(55);

            struct.arr_of_refs[i as unknown as number]!.id = 99;
         }

         expect(struct.arr_of_refs[0]!.id).to_be(99);
      });

      it('should rewrite deeply nested array access in ForIn', () => {
         const indices = [0];

         for (const i in indices) {
            expect(struct.complex_map.get('key1')![i as unknown as number]!.id).to_be(555);

            struct.complex_map.get('key1')![i as unknown as number]!.id = 111;
         }

         expect(struct.complex_map.get('key1')![0]!.id).to_be(111);
      });

      it('should rewrite blob access in ForIn', () => {
         const indices = [0];

         for (const i in indices) {
            expect(struct.simple_blob[i as unknown as number]).to_be(10);

            struct.simple_blob[i as unknown as number] = 99;
         }

         expect(struct.simple_blob[0]).to_be(99);
      });

      it('should rewrite ref<blob> access in ForIn', () => {
         const indices = [0];

         for (const i in indices) {
            expect(struct.ref_blob![i as unknown as number]).to_be(30);

            struct.ref_blob![i as unknown as number] = 99;
         }

         expect(struct.ref_blob![0]).to_be(99);
      });
   });
}