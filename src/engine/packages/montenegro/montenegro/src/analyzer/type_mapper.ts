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