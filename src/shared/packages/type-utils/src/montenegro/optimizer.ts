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