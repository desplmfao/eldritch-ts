'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/builder/visitors/optimizations/index_accessor/handlers/scoping.ts
 */

import type * as swc from '@swc/core/index';

import type { IndexAccessorRewriter } from '@self/builder/visitors/optimizations/index_accessor_rewriter';

export function push_scope(
   visitor: IndexAccessorRewriter
): void {
   visitor.current_scope = {
      variables: new Map(),
      parent: visitor.current_scope
   };
}

export function pop_scope(
   visitor: IndexAccessorRewriter
): void {
   if (visitor.current_scope.parent) {
      visitor.current_scope = visitor.current_scope.parent;
   }
}

export function process_params(
   visitor: IndexAccessorRewriter,
   //
   params: (swc.Param | swc.TsParameterProperty | swc.Pattern)[]
): void {
   for (const param of params) {
      let pat: swc.Pattern;

      if (
         'type' in param
         && (
            param.type === 'Parameter'
            || param.type === 'TsParameterProperty'
         )
      ) {
         pat = param.type === 'Parameter'
            ? param.pat
            : (param as swc.TsParameterProperty).param;
      } else {
         pat = param as swc.Pattern;
      }

      if (pat.type === 'Identifier') {
         const binding = pat as swc.BindingIdentifier;

         if (binding.typeAnnotation) {
            const raw_inner = binding.typeAnnotation.typeAnnotation;
            const inferred = visitor.inferencer.infer_from_type_annotation(raw_inner, visitor.current_scope, visitor.current_class_meta);

            if (inferred) {
               visitor.current_scope.variables.set(binding.value, inferred);
            }
         }
      }
   }
}