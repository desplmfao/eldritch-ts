'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/builder/visitors/optimizations/index_accessor/inference/handlers/expression.ts
 */

import type * as swc from '@swc/core/index';

import type { MetadataClassExtracted } from '@eldritch-engine/type-utils/guerrero/index';

import { TypeParser, stringify_type_node } from '@self/layout/parser';
import { handle_call_expression } from '@self/builder/visitors/optimizations/index_accessor/inference/handlers/call';

import type { Scope, InferredType } from '@self/builder/visitors/optimizations/index_accessor/types';
import type { TypeInferencer } from '@self/builder/visitors/optimizations/index_accessor/type_inferencer';

export function handle_conditional_expression(
   inferencer: TypeInferencer,
   //
   expr: swc.ConditionalExpression,
   //
   scope: Scope,
   current_class_meta?: MetadataClassExtracted
): InferredType | undefined {
   return inferencer.infer_type(expr.consequent, scope, current_class_meta)
      ?? inferencer.infer_type(expr.alternate, scope, current_class_meta);
}

export function handle_binary_expression(
   inferencer: TypeInferencer,
   //
   expr: swc.BinaryExpression,
   //
   scope: Scope,
   current_class_meta?: MetadataClassExtracted
): InferredType | undefined {
   return inferencer.infer_type(expr.right, scope, current_class_meta)
      ?? inferencer.infer_type(expr.left, scope, current_class_meta);
}

export function handle_sequence_expression(
   inferencer: TypeInferencer,
   //
   expr: swc.SequenceExpression,
   //
   scope: Scope,
   current_class_meta?: MetadataClassExtracted
): InferredType | undefined {
   if (expr.expressions.length > 0) {
      return inferencer.infer_type(expr.expressions[expr.expressions.length - 1]!, scope, current_class_meta);
   }

   return;
}

export function handle_assignment_expression(
   inferencer: TypeInferencer,
   //
   expr: swc.AssignmentExpression,
   //
   scope: Scope,
   current_class_meta?: MetadataClassExtracted
): InferredType | undefined {
   return inferencer.infer_type(expr.right, scope, current_class_meta);
}

export function handle_array_expression(
   inferencer: TypeInferencer,
   //
   expr: swc.ArrayExpression,
   //
   scope: Scope,
   current_class_meta?: MetadataClassExtracted
): InferredType | undefined {
   if (expr.elements.length > 0) {
      for (const el of expr.elements) {
         if (el) {
            const el_type = inferencer.infer_type(el.expression, scope, current_class_meta);

            if (el_type) {
               if (el.spread) {
                  return {
                     type: el_type.type,
                     source_path: el_type.source_path,
                     //
                     is_guerrero_wrapped: false,
                     element_is_guerrero_wrapped: el_type.element_is_guerrero_wrapped ?? el_type.is_guerrero_wrapped
                  };
               }

               return {
                  type: `${el_type.type}[]`,
                  source_path: el_type.source_path,
                  //
                  is_guerrero_wrapped: false,
                  element_is_guerrero_wrapped: el_type.is_guerrero_wrapped
               };
            }
         }
      }
   }

   return;
}

export function handle_arrow_function_expression(
   inferencer: TypeInferencer,
   //
   expr: swc.ArrowFunctionExpression,
   //
   scope: Scope,
   current_class_meta?: MetadataClassExtracted
): InferredType | undefined {
   if (expr.body.type !== 'BlockStatement') {
      return inferencer.infer_type(expr.body as swc.Expression, scope, current_class_meta);
   }

   return;
}

export function handle_await_expression(
   inferencer: TypeInferencer,
   //
   expr: swc.AwaitExpression,
   //
   scope: Scope,
   current_class_meta?: MetadataClassExtracted
): InferredType | undefined {
   const arg_type = inferencer.infer_type(expr.argument, scope, current_class_meta);

   if (arg_type) {
      try {
         const node = new TypeParser(arg_type.type).parse();

         if (
            node.kind === 'generic'
            && node.name === 'Promise'
            && node.type_arguments.length > 0
         ) {
            return {
               ...arg_type,
               type: stringify_type_node(node.type_arguments[0]!)
            };
         }
      } catch {
      }
   }

   return arg_type;
}

export function handle_new_expression(
   inferencer: TypeInferencer,
   //
   expr: swc.NewExpression,
   //
   scope: Scope,
   current_class_meta?: MetadataClassExtracted
): InferredType | undefined {
   if (expr.callee.type === 'Identifier') {
      const class_name = expr.callee.value;

      const meta = inferencer.ctx.registry.get_class_metadata(class_name, undefined, inferencer.ctx.file_path);

      if (meta) {
         let is_branded = meta.is_reflectable;

         if (!is_branded) {
            try {
               const resolved = inferencer.ctx.resolver.resolve(class_name, false, undefined, inferencer.ctx.file_path);

               is_branded = resolved.is_branded;
            } catch { }
         }

         return {
            type: class_name,
            source_path: meta.file_path,
            //
            is_struct_property: false,
            is_reflectable_struct: meta.is_reflectable,
            is_guerrero_wrapped: is_branded
         };
      }
   }

   return;
}

export function handle_ts_non_null_expression(
   inferencer: TypeInferencer,
   //
   expr: swc.TsNonNullExpression,
   //
   scope: Scope,
   current_class_meta?: MetadataClassExtracted
): InferredType | undefined {
   return inferencer.infer_type(expr.expression, scope, current_class_meta);
}

export function handle_ts_as_expression(
   inferencer: TypeInferencer,
   //
   expr: swc.TsAsExpression | swc.TsTypeAssertion,
   //
   scope: Scope,
   current_class_meta?: MetadataClassExtracted
): InferredType | undefined {
   return inferencer.infer_from_type_annotation(expr.typeAnnotation, scope, current_class_meta);
}

export function handle_parenthesis_expression(
   inferencer: TypeInferencer,
   //
   expr: swc.ParenthesisExpression,
   //
   scope: Scope,
   current_class_meta?: MetadataClassExtracted
): InferredType | undefined {
   return inferencer.infer_type(expr.expression, scope, current_class_meta);
}

export function handle_identifier(
   inferencer: TypeInferencer,
   //
   expr: swc.Identifier,
   //
   scope: Scope,
   current_class_meta?: MetadataClassExtracted
): InferredType | undefined {
   let current_scope: Scope | undefined = scope;

   while (current_scope) {
      if (current_scope.variables.has(expr.value)) {
         return current_scope.variables.get(expr.value);
      }

      current_scope = current_scope.parent;
   }

   return;
}

export function handle_call_wrapper(
   inferencer: TypeInferencer,
   //
   expr: swc.CallExpression,
   //
   scope: Scope,
   current_class_meta?: MetadataClassExtracted
): InferredType | undefined {
   return handle_call_expression(
      inferencer,
      //
      expr,
      //
      scope,
      current_class_meta
   );
}