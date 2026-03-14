'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/type-utils/src/montenegro/optimizer.ts
 */

import type { FunctionBody, IMontenegroEmitter } from '@self/montenegro/emitter';

export interface IFunctionOptimizerPass {
   run(body: FunctionBody): void;
}

export interface IModuleOptimizerPass {
   run(emitter: IMontenegroEmitter): void;
}

export interface IMontenegroOptimizer {
   readonly function_passes: IFunctionOptimizerPass[];
   readonly module_passes: IModuleOptimizerPass[];

   add_function_pass(pass: IFunctionOptimizerPass): void;
   add_module_pass(pass: IModuleOptimizerPass): void;

   run_function_optimizations(body: FunctionBody): void;
   run_module_optimizations(emitter: IMontenegroEmitter): void;
}