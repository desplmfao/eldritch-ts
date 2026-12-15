import type * as swc from '@swc/core/index';

import type { IBuildTimeRegistry } from '@self/builder/registry';
import type { ImportInfo } from '@self/tddi/index';

export interface IBuilderMiddleware {
   /**
    * called during the analysis phase for every CallExpression found in the project
    *
    * allows the middleware to identify if a method call
    *
    * triggers the aggregation of a distributed enum member (or other logic)
    */
   on_analyze_call_expression?(
      node: swc.CallExpression,
      registry: IBuildTimeRegistry,
      current_file_path: string,
      imports: Map<string, ImportInfo>
   ): void;
}