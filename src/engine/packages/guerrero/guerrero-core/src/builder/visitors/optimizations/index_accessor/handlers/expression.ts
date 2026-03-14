'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/builder/visitors/optimizations/index_accessor/handlers/expression.ts
 */

import type * as swc from '@swc/core/index';

import type { IndexAccessorRewriter } from '@self/builder/visitors/optimizations/index_accessor_rewriter';
import { unwrap_lhs } from '@self/builder/visitors/optimizations/index_accessor/ast_utils';

export function handle_update_expression(
   visitor: IndexAccessorRewriter,
   //
   n: swc.UpdateExpression
): void {
   const unwrapped = unwrap_lhs(n.argument);

   if (
      unwrapped
      && unwrapped.member.property.type === 'Computed'
   ) {
      if (visitor.inferencer.is_guerrero_collection(unwrapped.member.object, visitor.current_scope, visitor.current_class_meta).is_collection) {
         throw new Error(`forbidden update '++'/'--' on binary array at '${visitor.ctx.file_path}'. use .set() explicitly to avoid side effects`);
      }
   }
}

export function handle_assignment_expression(
   visitor: IndexAccessorRewriter,
   //
   n: swc.AssignmentExpression
): swc.AssignmentExpression {
   const unwrapped = unwrap_lhs(n.left);

   if (
      unwrapped
      && unwrapped.member.property.type === 'Computed'
   ) {
      const member = unwrapped.member;
      const coll_info = visitor.inferencer.is_guerrero_collection(member.object, visitor.current_scope, visitor.current_class_meta);

      if (coll_info.is_collection) {
         const span_key = `${member.span.start}:${member.span.end}`;

         visitor.processed_spans.add(span_key);

         if (n.operator === '=') {
            visitor.transformer.process_setter(member, n.right, coll_info.ref_depth);
         } else {
            visitor.transformer.process_compound_setter(
               n,
               member,
               unwrapped.is_non_null,
               coll_info.ref_depth,
               (e) => visitor.stringify_expression(e as swc.Expression)
            );
         }
      }
   }

   return n;
}

export function handle_member_expression(
   visitor: IndexAccessorRewriter,
   //
   n: swc.MemberExpression
): void {
   const span_key = `${n.span.start}:${n.span.end}`;

   if (
      n.property.type === 'Computed'
      && !visitor.processed_spans.has(span_key)
   ) {
      const coll_info = visitor.inferencer.is_guerrero_collection(n.object, visitor.current_scope, visitor.current_class_meta);

      if (coll_info.is_collection) {
         visitor.transformer.process_getter(n, coll_info.ref_depth);
      }
   }
}