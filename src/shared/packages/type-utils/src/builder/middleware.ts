'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/type-utils/src/builder/middleware.ts
 */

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