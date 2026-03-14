'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/optimizer/index.ts
 */

import type { FunctionBody, IMontenegroEmitter } from '@eldritch-engine/type-utils/montenegro/emitter';

import type {
   IMontenegroOptimizer,
   IFunctionOptimizerPass,
   IModuleOptimizerPass
} from '@eldritch-engine/type-utils/montenegro/optimizer';

import { DeadCodeEliminationPass } from '@self/optimizer/passes/function/dead_code_elimination';

import { TreeShakingPass } from '@self/optimizer/passes/module/tree_shaking';
import { FunctionInliningPass } from '@self/optimizer/passes/module/function_inlining';
import { HeuristicInlinerPass } from '@self/optimizer/passes/module/heuristic_inliner';
import { FunctionDeduplicationPass } from '@self/optimizer/passes/module/function_deduplication';
import { TailRecursionModuloPass } from '@self/optimizer/passes/module/tail_recursion_modulo';

export class MontenegroOptimizer implements IMontenegroOptimizer {
   readonly function_passes: IFunctionOptimizerPass[] = [];
   readonly module_passes: IModuleOptimizerPass[] = [];

   constructor() {
      // TODO: make this configurable like c O1, O2, O3, or none at all for debug builds

      // this.add_function_pass(new AlgebraicSimplificationPass());
      // this.add_function_pass(new ConstantFoldingPass());
      // this.add_function_pass(new StrengthReductionPass());

      // this.add_function_pass(new ConditionalPruningPass());
      // this.add_function_pass(new LoopUnrollerPass());
      // this.add_function_pass(new LinearLICMPass());

      // this.add_function_pass(new RedundantLoadEliminationPass());
      // this.add_function_pass(new LocalValueNumberingPass());
      // this.add_function_pass(new BranchFoldingPass());

      // this.add_function_pass(new GlobalPromotionPass());
      // this.add_function_pass(new CommonSubexpressionPass());
      this.add_function_pass(new DeadCodeEliminationPass());
      // this.add_function_pass(new PeepholeOptimizerPass());
      // this.add_function_pass(new StackOptimizationPass());

      this.add_module_pass(new TailRecursionModuloPass());
      // this.add_module_pass(new ArgumentSpecializationPass());

      this.add_module_pass(new FunctionDeduplicationPass());
      this.add_module_pass(new FunctionInliningPass());
      this.add_module_pass(new HeuristicInlinerPass());

      this.add_module_pass(new TreeShakingPass());
   }

   add_function_pass(pass: IFunctionOptimizerPass): void {
      this.function_passes.push(pass);
   }

   add_module_pass(pass: IModuleOptimizerPass): void {
      this.module_passes.push(pass);
   }

   run_function_optimizations(body: FunctionBody): void {
      const max_iterations = 5;

      let last_state = '';

      for (let i = 0; i < max_iterations; i++) {
         for (const pass of this.function_passes) {
            pass.run(body);
         }

         const current_state = JSON.stringify(body.instructions, this.z_$json_replacer);

         if (current_state === last_state) {
            break;
         }

         last_state = current_state;
      }
   }

   run_module_optimizations(emitter: IMontenegroEmitter): void {
      for (const pass of this.module_passes) {
         pass.run(emitter);
      }
   }

   z_$json_replacer(_key: string, value: any): any {
      if (typeof value === 'bigint') {
         return value.toString() + 'n';
      }

      return value;
   }
}