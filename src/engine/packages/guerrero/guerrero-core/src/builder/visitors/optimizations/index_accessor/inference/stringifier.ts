'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/builder/visitors/optimizations/index_accessor/inference/stringifier.ts
 */

import type * as swc from '@swc/core/index';

import type { MetadataClassExtracted } from '@eldritch-engine/type-utils/guerrero/index';

import type { RewriterContext, Scope, InferredType } from '@self/builder/visitors/optimizations/index_accessor/types';

export type TypeInferenceCallback = (
   expr: swc.Expression,
   scope: Scope,
   current_class_meta?: MetadataClassExtracted
) => InferredType | undefined;

export function entity_name_to_expression(
   node: swc.TsEntityName
): swc.Expression {
   if (node.type === 'Identifier') {
      return node;
   }

   return {
      type: 'MemberExpression',
      object: entity_name_to_expression(node.left),
      property: node.right,
      // @ts-expect-error
      span: node.span
   } as swc.MemberExpression;
}

export function stringify_type_with_inference(
   ctx: RewriterContext,
   //
   node: swc.TsType,
   scope: Scope,
   current_class_meta: MetadataClassExtracted | undefined,
   infer_fn: TypeInferenceCallback
): string {
   switch (node.type) {
      case 'TsTypeQuery': {
         const expr = entity_name_to_expression(node.exprName as swc.Identifier);
         const inferred = infer_fn(expr, scope, current_class_meta);

         if (inferred) {
            return inferred.type;
         }

         break;
      }

      case 'TsTypeReference': {
         if (node.typeName.type === 'Identifier') {
            let type_name = node.typeName.value;

            if (node.typeParams) {
               const params = node.typeParams.params
                  .map((p) => stringify_type_with_inference(ctx, p, scope, current_class_meta, infer_fn))
                  .join(', ');

               type_name += `<${params}>`;
            }

            return type_name;
         }

         break;
      }

      case 'TsArrayType': {
         const element_type = stringify_type_with_inference(ctx, node.elemType, scope, current_class_meta, infer_fn);

         if (
            node.elemType.type === 'TsUnionType'
            || node.elemType.type === 'TsIntersectionType'
            || node.elemType.type === 'TsParenthesizedType'
         ) {
            return `(${element_type})[]`;
         }

         return `${element_type}[]`;
      }

      case 'TsUnionType': {
         return node.types
            .map((t) => stringify_type_with_inference(ctx, t, scope, current_class_meta, infer_fn))
            .join(' | ');
      }

      case 'TsIntersectionType': {
         const is_brand_marker = (t: swc.TsType) => {
            if (t.type === 'TsTypeLiteral') {
               return t.members
                  .some((m) =>
                     m.type === 'TsPropertySignature'
                     && m.key.type === 'Identifier'
                     && (
                        m.key.value === 'z_$guerrero'
                        || m.key.value === 'z_$tddi'
                     )
                  );
            }

            return false;
         };

         const filtered = node.types.filter((t) => !is_brand_marker(t));

         if (filtered.length > 0) {
            return stringify_type_with_inference(ctx, filtered[0]!, scope, current_class_meta, infer_fn);
         }

         break;
      }

      case 'TsTupleType': {
         return `[${node.elemTypes
            .map((et) => stringify_type_with_inference(ctx, et.ty, scope, current_class_meta, infer_fn))
            .join(', ')}]`;
      }

      case 'TsParenthesizedType': {
         return `(${stringify_type_with_inference(ctx, node.typeAnnotation, scope, current_class_meta, infer_fn)})`;
      }

      case 'TsKeywordType': {
         return node.kind;
      }

      case 'TsLiteralType': {
         const literal = node.literal;

         switch (literal.type) {
            case 'NumericLiteral': {
               return String(literal.value);
            }

            case 'StringLiteral': {
               return `'${literal.value}'`;
            }

            case 'BooleanLiteral': {
               return String(literal.value);
            }

            case 'BigIntLiteral': {
               return `${literal.value}n`;
            }
         }

         break;
      }
   }

   const start = node.span.start - ctx.file_span_start;
   const end = node.span.end - ctx.file_span_start;

   if (
      start >= 0
      && end <= ctx.source_code.length
   ) {
      return ctx.source_code.slice(start, end).trim();
   }

   return '';
}