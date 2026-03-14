'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos-tests/src/runtime/visitors/index_accessor_rewriter/nodes/SwitchStatement.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IAllocator } from '@eldritch-engine/type-utils/guerrero/index';

import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';

import { SharedStruct, populate_shared_struct } from '@self/runtime/visitors/index_accessor_rewriter/shared';

export function make_test() {
   describe('index accessor rewriter - SwitchStatement', () => {
      let allocator: IAllocator;
      let struct: SharedStruct;

      before_each(() => {
         allocator = new TlsfAllocator(new ArrayBuffer(1024 * 128));
         struct = allocator.create(SharedStruct);

         populate_shared_struct(allocator, struct);
      });

      it('should rewrite aliases defined inside a case block', () => {
         let val = 0;

         switch (true) {
            case true: {
               const alias = struct.prim_arr;
               alias[0] = 99;

               val = alias[0]!;

               break;
            }
         }

         expect(val).to_be(99);
         expect(struct.prim_arr[0]).to_be(99);
      });

      it('should rewrite index access used as the switch discriminant', () => {
         let result = '';

         switch (struct.str_arr[0]) {
            case 'a': {
               struct.str_arr[0] = 'z';
               result = struct.str_arr[0]!;

               break;
            }
         }

         expect(result).to_be('z');
      });

      it('should handle ref_to_arr within a switch', () => {
         switch (struct.ref_to_arr![0]) {
            case 77: {
               struct.ref_to_arr![0] = 99;

               break;
            }
         }

         expect(struct.ref_to_arr![0]).to_be(99);
      });

      it('should rewrite deeply nested types used as switch discriminant', () => {
         let result = 0;

         switch (struct.complex_map.get('key1')![0]!.id) {
            case 555: {
               struct.complex_map.get('key1')![0]!.id = 111;
               result = struct.complex_map.get('key1')![0]!.id;

               break;
            }
         }

         expect(result).to_be(111);
      });

      it('should rewrite blob access used as switch discriminant', () => {
         let result = 0;

         switch (struct.simple_blob[0]) {
            case 10: {
               struct.simple_blob[0] = 99;
               result = struct.simple_blob[0];

               break;
            }
         }

         expect(result).to_be(99);
      });
   });
}