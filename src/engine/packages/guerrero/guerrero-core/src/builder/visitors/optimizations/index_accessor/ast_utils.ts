'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/builder/visitors/optimizations/index_accessor/ast_utils.ts
 */

import type * as swc from '@swc/core/index';

import { find_nearest_sequence, CORRECTION_SEARCH_RADIUS } from '@eldritch-engine/utils/safe_replace';

import { type_node_to_string } from '@self/visitors/utils/ast_helpers';

import type { RewriterContext } from '@self/builder/visitors/optimizations/index_accessor/types';

export const MAX_UNWRAP_DEPTH = 150;

export function unwrap_type_node(
   node: swc.TsType
): {
   node: swc.TsType,
   is_wrapped: boolean;
} {
   if (
      node.type === 'TsTypeReference'
      && node.typeName.type === 'Identifier'
      && (
         node.typeName.value === 't'
         || node.typeName.value === 'OmitGuerreroBrand'
      )
      && node.typeParams
      && node.typeParams.params.length === 1
   ) {
      return {
         node: node.typeParams.params[0]!,
         is_wrapped: true
      };
   }

   return {
      node,
      is_wrapped: false
   };
}

export function stringify_expression(
   ctx: RewriterContext,
   //
   expr: swc.Expression,
   is_collection_fn: (
      e: swc.Expression
   ) => {
      is_collection: boolean,
      ref_depth: number;
   }
): string {
   switch (expr.type) {
      case 'Identifier': {
         return expr.value;
      }

      case 'ThisExpression': {
         return 'this';
      }

      case 'NumericLiteral': {
         return String(expr.value);
      }

      case 'StringLiteral': {
         return `'${expr.value.replace(/'/g, `\\'`)}'`;
      }

      case 'MemberExpression': {
         const obj = stringify_expression(ctx, expr.object, is_collection_fn);

         if (expr.property.type === 'Identifier') {
            return `${obj}.${expr.property.value}`;
         }

         if (expr.property.type === 'Computed') {
            const prop = stringify_expression(ctx, expr.property.expression, is_collection_fn);
            const coll_info = is_collection_fn(expr.object);

            if (coll_info.is_collection) {
               const value_inject = 'value.'.repeat(coll_info.ref_depth);

               return `${obj}.${value_inject}get(${prop})`;
            }

            return `${obj}[${prop}]`;
         }

         break;
      }

      case 'TsNonNullExpression': {
         return `${stringify_expression(ctx, expr.expression, is_collection_fn)}!`;
      }

      case 'TsAsExpression': {
         return `${stringify_expression(ctx, expr.expression, is_collection_fn)} as ${type_node_to_string(ctx.source_code, ctx.file_span_start, expr.typeAnnotation)}`;
      }

      case 'CallExpression': {
         return ctx.decoder.decode(
            ctx.code_bytes.subarray(
               expr.span.start - ctx.file_span_start,
               expr.span.end - ctx.file_span_start
            )
         );
      }
   }

   return ctx.decoder.decode(
      ctx.code_bytes.subarray(
         (expr as swc.MemberExpression).span.start - ctx.file_span_start,
         (expr as swc.MemberExpression).span.end - ctx.file_span_start
      )
   );
}

export function find_anchor(
   ctx: RewriterContext,
   //
   char: string,
   near_offset: number
): number | null {
   return find_nearest_sequence(
      ctx.code_bytes,
      new TextEncoder().encode(char),
      near_offset - ctx.file_span_start,
      CORRECTION_SEARCH_RADIUS
   );
}

export function unwrap_lhs(
   node: swc.Expression | swc.Pattern
): {
   member: swc.MemberExpression;
   is_non_null: boolean;
} | undefined {
   let current = node;
   let is_non_null = false;

   for (let i = 0; i < MAX_UNWRAP_DEPTH; i++) {
      switch (current.type) {
         case 'TsNonNullExpression': {
            is_non_null = true;
            current = current.expression;

            continue;
         }

         case 'TsAsExpression':
         case 'TsTypeAssertion':
         case 'ParenthesisExpression': {
            current = current.expression;

            continue;

         }
         case 'MemberExpression': {
            return {
               member: current,
               is_non_null
            };
         }

         default: {
            return;
         }
      }
   }

   return;
}