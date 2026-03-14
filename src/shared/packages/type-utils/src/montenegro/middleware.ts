'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/type-utils/src/montenegro/middleware.ts
 */

import type * as swc from '@swc/core/index';

import { Valtype } from '@self/montenegro/wasm';
import type { IMontenegroContext } from '@self/montenegro/context';

/**
 * metadata for an external function import
 */
export interface MontenegroImportMetadata {
   params: Valtype[];
   return_type?: Valtype;
}

/**
 * interface for extending the aot compiler's behavior
 */
export interface IMontenegroMiddleware {
   /**
    * returns a list of identifiers that are reserved as globals
    *
    * the compiler will prevent user code from shadowing or overwriting these names
    */
   get_globals?(): string[];

   /**
    * called when the analyzer encounters an identifier it doesn't recognize as a local function
    *
    * allows the middleware to provide a wasm signature for an external import
    */
   resolve_import?(
      name: string
   ): MontenegroImportMetadata | undefined;

   /**
    * called before the default call expression handling
    *
    * return true to indicate the middleware has handled emission for this node
    */
   on_call_expression?(
      ctx: IMontenegroContext,
      //
      node: swc.CallExpression
   ): boolean;

   /**
    * a specialized hook for emitting custom wasm for specific calls (intrinsics)
    *
    * unlike on_call_expression, this provides a resolved name and argument list
    */
   on_emit_call?(
      ctx: IMontenegroContext,
      //
      name: string,
      args: swc.ExprOrSpread[]
   ): boolean;
}