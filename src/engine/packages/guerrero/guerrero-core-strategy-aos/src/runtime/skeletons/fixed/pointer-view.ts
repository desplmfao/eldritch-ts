import type { SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';

import { PrimitiveView } from '@self/runtime/skeletons/fixed/fixed-primitive';

export class PointerView extends PrimitiveView<number> {
   static override readonly z_$schema: SchemaLayout = {
      class_ctor: PointerView,
      total_size: 4,
      alignment: 4,
      properties: [],
      has_dynamic_data: false
   };

   override get value(): number {
      return this.z_$views.u32[this.z_$byte_offset >> 2]!;
   }

   override set value(v: number) {
      this.z_$views.u32[this.z_$byte_offset >> 2] = v;
   }
}