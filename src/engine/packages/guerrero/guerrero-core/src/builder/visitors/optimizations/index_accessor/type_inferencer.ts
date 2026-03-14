'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/builder/visitors/optimizations/index_accessor/type_inferencer.ts
 */

import type * as swc from '@swc/core/index';

import type { MetadataClassExtracted } from '@eldritch-engine/type-utils/guerrero/index';

import { unwrap_type_node } from '@self/builder/visitors/optimizations/index_accessor/ast_utils';
import type { RewriterContext, Scope, InferredType } from '@self/builder/visitors/optimizations/index_accessor/types';

import { contains_guerrero_marker, is_marker_import } from '@self/builder/visitors/optimizations/index_accessor/inference/markers';
import { resolve_property_type, resolve_property_type_from_inferred, resolve_method_return_type, resolve_function_return_type } from '@self/builder/visitors/optimizations/index_accessor/inference/resolution';

import { handle_member_expression } from '@self/builder/visitors/optimizations/index_accessor/inference/handlers/member';
import { stringify_type_with_inference, entity_name_to_expression } from '@self/builder/visitors/optimizations/index_accessor/inference/stringifier';

import {
   handle_assignment_expression,
   handle_array_expression,
   handle_arrow_function_expression,
   handle_await_expression,
   handle_binary_expression,
   handle_call_wrapper,
   handle_conditional_expression,
   handle_identifier,
   handle_new_expression,
   handle_parenthesis_expression,
   handle_sequence_expression,
   handle_ts_as_expression,
   handle_ts_non_null_expression
} from '@self/builder/visitors/optimizations/index_accessor/inference/handlers/expression';

export class TypeInferencer {
   constructor(
      public readonly ctx: RewriterContext
   ) {
   }

   is_marker_import(name: string, source_path?: string) {
      return is_marker_import(this.ctx, name, source_path);
   }

   contains_guerrero_marker(type_string: string, source_path?: string) {
      return contains_guerrero_marker(this.ctx, type_string, source_path);
   }

   resolve_property_type(class_name: string, prop_name: string, context_file_path: string, visited?: Set<string>) {
      return resolve_property_type(this.ctx, class_name, prop_name, context_file_path, visited);
   }

   resolve_method_return_type(class_name: string, method_name: string, context_file_path: string, visited?: Set<string>) {
      return resolve_method_return_type(this.ctx, class_name, method_name, context_file_path, visited);
   }

   resolve_function_return_type(fn_name: string, context_file_path: string) {
      return resolve_function_return_type(this.ctx, fn_name, context_file_path);
   }

   resolve_property_type_from_inferred(parent_type: InferredType, prop_name: string) {
      return resolve_property_type_from_inferred(this.ctx, parent_type, prop_name);
   }

   is_guerrero_collection(
      obj: swc.Expression,
      scope: Scope,
      current_class_meta?: MetadataClassExtracted
   ): {
      is_collection: boolean,
      ref_depth: number;
   } {
      const inferred = this.infer_type(obj, scope, current_class_meta);

      if (
         !inferred
         || !inferred.is_guerrero_wrapped
      ) {
         return {
            is_collection: false,
            ref_depth: 0
         };
      }

      let current_type = inferred.type;
      let current_path = inferred.source_path ?? this.ctx.file_path;

      let ref_depth = 0;
      let is_first_iteration = true;

      for (let i = 0; i < 10; i++) {
         try {
            const resolved = this.ctx.resolver.resolve(current_type, false, undefined, current_path);

            let info = resolved.binary_type_info;

            if (
               !info.element_type
               && info.is_union
               && info.variants
            ) {
               for (const v of info.variants) {
                  if (v.binary_info.element_type) {
                     info = v.binary_info;

                     break;
                  }
               }
            }

            if (
               info.is_ptr
               && !info.has_dynamic_data
               && info.element_type
            ) {
               if (!(
                  is_first_iteration
                  && inferred.is_struct_property
               )) {
                  ref_depth++;
               }

               current_type = info.element_type;
               current_path = resolved.source_path ?? current_path;

               is_first_iteration = false;

               continue;
            }

            is_first_iteration = false;

            const is_coll = !!(
               (
                  info.element_type
                  && (
                     info.is_dynamic
                     || info.element_count != null
                  )
               )
               || info.is_tuple
            );

            if (is_coll) {
               return {
                  is_collection: true,
                  ref_depth
               };
            }

            if (
               inferred.is_struct_property === true
               && inferred.is_reflectable_struct === true
               && inferred.is_guerrero_wrapped
            ) {
               const is_struct_coll = !!(
                  info.element_type
                  || info.key_type
                  || info.is_tuple
               );

               if (is_struct_coll) {
                  return {
                     is_collection: true,
                     ref_depth
                  };
               }
            }

            break;
         } catch {
            break;
         }
      }

      return {
         is_collection: this.contains_guerrero_marker(current_type, current_path),
         ref_depth
      };
   }

   infer_from_type_annotation(
      type_ann: swc.TsType,
      scope: Scope,
      current_class_meta?: MetadataClassExtracted
   ): InferredType | undefined {
      if (type_ann.type === 'TsTypeQuery') {
         const expr = entity_name_to_expression(type_ann.exprName as swc.Identifier);

         return this.infer_type(expr, scope, current_class_meta);
      }

      const { node: inner_type, is_wrapped } = unwrap_type_node(type_ann);

      const type_str = stringify_type_with_inference(
         this.ctx,
         //
         inner_type,
         //
         scope,
         current_class_meta,
         (e, s, c) => this.infer_type(e, s, c)
      );

      let is_branded = false;

      try {
         const resolved = this.ctx.resolver.resolve(type_str, false, undefined, this.ctx.file_path);

         is_branded = resolved.is_branded;
      } catch {
      }

      return {
         type: type_str,
         source_path: this.ctx.file_path,
         //
         is_struct_property: false,
         is_reflectable_struct: false,
         is_guerrero_wrapped: is_wrapped
            || is_branded
            || this.contains_guerrero_marker(type_str, this.ctx.file_path)
      };
   }

   infer_type(
      expr: swc.Expression,
      scope: Scope,
      current_class_meta?: MetadataClassExtracted
   ): InferredType | undefined {
      switch (expr.type) {
         case 'ConditionalExpression': {
            return handle_conditional_expression(this, expr, scope, current_class_meta);
         }

         case 'BinaryExpression': {
            return handle_binary_expression(this, expr, scope, current_class_meta);
         }

         case 'SequenceExpression': {
            return handle_sequence_expression(this, expr, scope, current_class_meta);
         }

         case 'AssignmentExpression': {
            return handle_assignment_expression(this, expr, scope, current_class_meta);
         }

         case 'ArrayExpression': {
            return handle_array_expression(this, expr, scope, current_class_meta);
         }

         case 'ArrowFunctionExpression': {
            return handle_arrow_function_expression(this, expr, scope, current_class_meta);
         }

         case 'AwaitExpression': {
            return handle_await_expression(this, expr, scope, current_class_meta);
         }

         case 'NewExpression': {
            return handle_new_expression(this, expr, scope, current_class_meta);
         }

         case 'CallExpression': {
            return handle_call_wrapper(this, expr, scope, current_class_meta);
         }

         case 'TsNonNullExpression': {
            return handle_ts_non_null_expression(this, expr, scope, current_class_meta);
         }

         case 'TsAsExpression':
         case 'TsTypeAssertion': {
            return handle_ts_as_expression(this, expr, scope, current_class_meta);
         }

         case 'ParenthesisExpression': {
            return handle_parenthesis_expression(this, expr, scope, current_class_meta);
         }

         case 'Identifier': {
            return handle_identifier(this, expr, scope, current_class_meta);
         }

         case 'MemberExpression': {
            return handle_member_expression(this, expr, scope, current_class_meta);
         }

         default: {
            return;
         }
      }
   }
}