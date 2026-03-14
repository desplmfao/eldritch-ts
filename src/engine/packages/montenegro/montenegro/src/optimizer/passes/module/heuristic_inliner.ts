'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/optimizer/passes/module/heuristic_inliner.ts
 */

import type { FunctionBody } from '@eldritch-engine/type-utils/montenegro/emitter';
import type { IModuleOptimizerPass } from '@eldritch-engine/type-utils/montenegro/optimizer';

import { FunctionInliningPass } from '@self/optimizer/passes/module/function_inlining';

export class HeuristicInlinerPass extends FunctionInliningPass implements IModuleOptimizerPass {
   readonly AUTO_INLINE_THRESHOLD = 15;

   override z_$should_inline(
      caller: FunctionBody,
      target: FunctionBody
   ): boolean {
      if (caller.name === target.name) {
         return false;
      }

      if (target.force_inline) {
         return true;
      }

      if (target.instructions.length <= this.AUTO_INLINE_THRESHOLD) {
         return true;
      }

      return false;
   }
}