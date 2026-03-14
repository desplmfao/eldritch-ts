'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/visitors/index_accessor_rewriter/nodes/CatchClause.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';

import { SharedStruct, populate_shared_struct } from '@self/runtime/visitors/index_accessor_rewriter/shared';

export function make_test() {
   describe('index accessor rewriter - CatchClause', () => {
      let allocator: IAllocator;
      let struct: SharedStruct;

      before_each(() => {
         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 128));
         struct = allocator.create(SharedStruct);

         populate_shared_struct(allocator, struct);
      });

      it('should rewrite access to an array thrown and caught', () => {
         try {
            throw struct.prim_arr;
         } catch (e) {
            const arr = e as typeof struct.prim_arr;

            expect(arr[0]).to_be(10);

            arr[0] = 99;

            expect(struct.prim_arr[0]).to_be(99);
         }
      });

      it('should rewrite access to a struct array thrown and caught', () => {
         try {
            throw struct.struct_arr;
         } catch (e) {
            const arr = e as typeof struct.struct_arr;

            expect(arr[0]!.id).to_be(99);

            arr[0]!.id = 88;

            expect(struct.struct_arr[0]!.id).to_be(88);
         }
      });

      it('should gracefully handle locally scoped aliases in catch', () => {
         try {
            throw new Error();
         } catch (e) {
            const arr = struct.multi_arr;

            arr[0]![0] = 99;

            expect(arr[0]![0]).to_be(99);
         }
      });

      it('should rewrite access to deeply nested types thrown and caught', () => {
         try {
            throw struct.complex_map;
         } catch (e) {
            const m = e as typeof struct.complex_map;

            expect(m.get('key1')![0]!.id).to_be(555);

            m.get('key1')![0]!.id = 111;

            expect(struct.complex_map.get('key1')![0]!.id).to_be(111);
         }
      });

      it('should rewrite blob access when caught', () => {
         try {
            throw struct.simple_blob;
         } catch (e) {
            const b = e as typeof struct.simple_blob;

            expect(b[0]).to_be(10);
            b[0] = 99;
            expect(struct.simple_blob[0]).to_be(99);
         }
      });

      it('should rewrite ref<blob> access when caught', () => {
         try {
            throw struct.ref_blob;
         } catch (e) {
            const b = e as typeof struct.ref_blob;

            expect(b![0]).to_be(30);
            b![0] = 99;
            expect(struct.ref_blob![0]).to_be(99);
         }
      });
   });
}