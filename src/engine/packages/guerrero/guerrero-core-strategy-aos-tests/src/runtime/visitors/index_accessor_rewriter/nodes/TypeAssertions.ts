'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/visitors/index_accessor_rewriter/nodes/TypeAssertions.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';
import type { t, u32 } from '@eldritch-engine/type-utils/guerrero/markers';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';

import { SharedStruct, populate_shared_struct, type Res } from '@self/runtime/visitors/index_accessor_rewriter/shared';

export function make_test() {
   describe('index accessor rewriter - TypeAssertions', () => {
      let allocator: IAllocator;
      let struct: SharedStruct;

      before_each(() => {
         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 128));
         struct = allocator.create(SharedStruct);

         populate_shared_struct(allocator, struct);
      });

      it('should infer type through `as` assertion', () => {
         const arr = struct.prim_arr as typeof struct.prim_arr;

         expect(arr[0]).to_be(10);
         arr[0] = 99;
         expect(struct.prim_arr[0]).to_be(99);
      });

      it('should infer type through generic bracket assertion', () => {
         const arr = <t<u32[]>>(struct.prim_arr);

         expect(arr[1]).to_be(20);
         arr[1] = 99;
         expect(struct.prim_arr[1]).to_be(99);
      });

      it('should infer type through assertion for complex nested types', () => {
         const arr = struct.multi_arr as typeof struct.multi_arr;

         expect(arr[0]![0]).to_be(1);
         arr[0]![0] = 99;
         expect(struct.multi_arr[0]![0]).to_be(99);
      });

      it('should infer deeply nested types through assertion', () => {
         const m = struct.complex_map as typeof struct.complex_map;

         expect(m.get('key1')![0]!.id).to_be(555);
         m.get('key1')![0]!.id = 111;
         expect(struct.complex_map.get('key1')![0]!.id).to_be(111);
      });

      it('should infer blob type through assertion', () => {
         const b = struct.simple_blob as typeof struct.simple_blob;

         expect(b[0]).to_be(10);
         b[0] = 99;
         expect(struct.simple_blob[0]).to_be(99);
      });

      it('should infer type through generic alias that intersects (Res<T>)', () => {
         const arr = struct.prim_arr as Res<typeof struct.prim_arr>;

         expect(arr[0]).to_be(10);
         arr[0] = 99;
         expect(struct.prim_arr[0]).to_be(99);
      });
   });
}