'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/runtime/skeletons/fixed/pointer-view.ts
 */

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