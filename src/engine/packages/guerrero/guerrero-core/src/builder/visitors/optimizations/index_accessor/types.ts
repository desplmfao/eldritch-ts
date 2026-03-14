'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/builder/visitors/optimizations/index_accessor/types.ts
 */

import type { IBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';
import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

export interface InferredType {
   type: string;
   source_path?: string;
   //
   is_struct_property?: boolean;
   is_reflectable_struct?: boolean;
   is_guerrero_wrapped?: boolean;
   element_is_guerrero_wrapped?: boolean;
}

export interface Scope {
   variables: Map<string, InferredType>;
   parent?: Scope;
}

export class RewriterContext {
   constructor(
      public readonly registry: IBuildTimeRegistry,
      public readonly resolver: ITypeResolver,
      public readonly file_path: string,
      public readonly source_code: string,
      public readonly code_bytes: Uint8Array,
      public readonly strict: boolean,
      public file_span_start: number = 0,
      public readonly decoder: TextDecoder = new TextDecoder()
   ) {
   }
}