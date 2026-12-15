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