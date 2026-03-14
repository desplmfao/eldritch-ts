'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/type_mapper.ts
 */

import type { BinaryTypeInfo } from '@eldritch-engine/type-utils/guerrero/index';

import { Valtype } from '@eldritch-engine/type-utils/montenegro/wasm';

export class TypeMapper {
   static get_wasm_type(
      info: BinaryTypeInfo,
      //
      ts_type_hint?: string
   ): Valtype {
      if (
         info.is_ptr
         || info.is_enum
         || info.is_union
         || info.is_tuple
         || info.is_nested_struct
         || info.is_abstract_type
      ) {
         return Valtype.i32;
      }

      const hint = (ts_type_hint || info.element_type || '').toLowerCase();

      const is_float = hint === 'f32'
         || hint === 'f64';

      switch (info.size) {
         case 0: {
            return Valtype.i32;
         }

         case 1:
         case 2:
         case 4: {
            return is_float
               ? Valtype.f32
               : Valtype.i32;
         }

         case 8: {
            return is_float
               ? Valtype.f64
               : Valtype.i64;
         }

         default: {
            return Valtype.i32;
         }
      }
   }
}