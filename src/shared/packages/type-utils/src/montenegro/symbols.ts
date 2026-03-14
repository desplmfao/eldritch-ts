'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/type-utils/src/montenegro/symbols.ts
 */

import { Valtype } from '@self/montenegro/wasm';

export interface LocalSymbol {
   /** */
   name: string;
   /** */
   wasm_type: Valtype;
   /** */
   ts_type: string;
   /** */
   index: number;
   /** */
   is_virtual: boolean;
}

export interface Scope {
   /** */
   symbols: Map<string, LocalSymbol>;
   /** */
   parent?: Scope;
   /** */
   depth: number;
}