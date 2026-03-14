'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/builder/visitors/optimizations/index_accessor/handlers/variable.ts
 */

import type * as swc from '@swc/core/index';

import type { IndexAccessorRewriter } from '@self/builder/visitors/optimizations/index_accessor_rewriter';
import type { InferredType } from '@self/builder/visitors/optimizations/index_accessor/types';

export function process_object_pattern(
   visitor: IndexAccessorRewriter,
   //
   pattern: swc.ObjectPattern,
   inferred: InferredType | undefined
) {
   if (!inferred) {
      return;
   }

   for (const prop of pattern.properties) {
      switch (prop.type) {
         case 'AssignmentPatternProperty': {
            switch (prop.key.type) {
               case 'Identifier': {
                  const key_name = prop.key.value;
                  const prop_type = visitor.inferencer.resolve_property_type_from_inferred(inferred, key_name);

                  if (prop_type) {
                     visitor.current_scope.variables.set(key_name, prop_type);
                  }

                  break;
               }
            }

            break;
         }

         case 'KeyValuePatternProperty': {
            switch (prop.key.type) {
               case 'Identifier': {
                  const key_name = prop.key.value;
                  const prop_type = visitor.inferencer.resolve_property_type_from_inferred(inferred, key_name);

                  switch (prop.value.type) {
                     case 'Identifier': {
                        const var_name = prop.value.value;

                        if (prop_type) {
                           visitor.current_scope.variables.set(var_name, prop_type);
                        }

                        break;
                     }

                     case 'ObjectPattern': {
                        process_object_pattern(visitor, prop.value, prop_type);

                        break;
                     }
                  }

                  break;
               }
            }

            break;
         }
      }
   }
}

export function handle_variable_declarator(
   visitor: IndexAccessorRewriter,
   //
   n: swc.VariableDeclarator
): swc.VariableDeclarator {
   switch (n.id.type) {
      case 'Identifier': {
         switch (!!((n.id as swc.BindingIdentifier).typeAnnotation)) {
            case true: {
               const raw_inner = (n.id as swc.BindingIdentifier).typeAnnotation?.typeAnnotation;

               switch (!!raw_inner) {
                  case true: {
                     const inferred = visitor.inferencer.infer_from_type_annotation(raw_inner!, visitor.current_scope, visitor.current_class_meta);

                     if (inferred) {
                        visitor.current_scope.variables.set(n.id.value, inferred);
                     }

                     break;
                  }
               }

               break;
            }

            case false: {
               switch (!!(n.init)) {
                  case true: {
                     const inferred = visitor.inferencer.infer_type(n.init!, visitor.current_scope, visitor.current_class_meta);

                     if (inferred) {
                        visitor.current_scope.variables.set(n.id.value, inferred!);
                     }

                     break;
                  }
               }

               break;
            }
         }

         break;
      }

      case 'ObjectPattern': {
         switch (!!(n.init)) {
            case true: {
               const inferred = visitor.inferencer.infer_type(n.init!, visitor.current_scope, visitor.current_class_meta);

               process_object_pattern(visitor, n.id, inferred);

               break;
            }
         }

         break;
      }
   }

   return n;
}