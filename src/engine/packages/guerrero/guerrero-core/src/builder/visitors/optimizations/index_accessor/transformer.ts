'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/builder/visitors/optimizations/index_accessor/transformer.ts
 */

import type * as swc from '@swc/core/index';

import type { CodeTransformation } from '@eldritch-engine/utils/std/string';

import type { RewriterContext } from '@self/builder/visitors/optimizations/index_accessor/types';
import { find_anchor } from '@self/builder/visitors/optimizations/index_accessor/ast_utils';

export class AccessorTransformer {
   ctx: RewriterContext;
   transformations: CodeTransformation[];

   constructor(
      ctx: RewriterContext,
      transformations: CodeTransformation[]
   ) {
      this.ctx = ctx;
      this.transformations = transformations;
   }

   process_getter(
      n: swc.MemberExpression,
      ref_depth: number
   ) {
      const open_idx = find_anchor(this.ctx, '[', (n.object as swc.MemberExpression).span.end);
      const close_idx = find_anchor(this.ctx, ']', n.property.span.end);

      if (
         open_idx == null
         || close_idx == null
      ) {
         return;
      }

      const preceding = this.ctx.source_code.substring(open_idx - 5, open_idx);
      const is_optional = /\?\.[\s\r\n]*$/.test(preceding);

      const value_inject = 'value.'.repeat(ref_depth);

      const text = is_optional
         ? `${value_inject}get(`
         : `.${value_inject}get(`;

      this.transformations.push({
         start: open_idx,
         end: open_idx + 1,
         text: text,
         anchor: '['
      });

      this.transformations.push({
         start: close_idx,
         end: close_idx + 1,
         text: ')',
         anchor: ']'
      });
   }

   process_setter(
      n: swc.MemberExpression,
      value: swc.Expression,
      ref_depth: number
   ) {
      const open_idx = find_anchor(this.ctx, '[', (n.object as swc.MemberExpression).span.end);
      const close_idx = find_anchor(this.ctx, ']', n.property.span.end);
      const equals_idx = find_anchor(this.ctx, '=', n.property.span.end);

      if (
         open_idx == null
         || close_idx == null
         || equals_idx == null
      ) {
         return;
      }

      const value_inject = 'value.'.repeat(ref_depth);

      this.transformations.push({
         start: open_idx,
         end: open_idx + 1,
         text: `.${value_inject}set(`,
         anchor: '['
      });

      this.transformations.push({
         start: close_idx,
         end: (value as swc.MemberExpression).span.start - this.ctx.file_span_start,
         text: ', ',
         anchor: ']'
      });

      const val_end = (value as swc.MemberExpression).span.end - this.ctx.file_span_start;

      this.transformations.push({
         start: val_end,
         end: val_end,
         text: ')',
         anchor: ''
      });
   }

   process_compound_setter(
      n: swc.AssignmentExpression,
      member: swc.MemberExpression,
      is_non_null: boolean,
      ref_depth: number,
      stringify_expr: (e: swc.Expression | swc.Pattern | swc.Super) => string
   ) {
      const op = n.operator.replace('=', '');
      const obj_text = stringify_expr(member.object);

      const prop_text = member.property.type === 'Computed'
         ? stringify_expr(member.property.expression)
         : stringify_expr(member.property as swc.Expression);

      const open_idx = find_anchor(this.ctx, '[', (member.object as swc.MemberExpression).span.end);
      const close_idx = find_anchor(this.ctx, ']', member.property.span.end);

      if (
         open_idx == null
         || close_idx == null
      ) {
         return;
      }

      const value_inject = 'value.'.repeat(ref_depth);

      this.transformations.push({
         start: open_idx,
         end: open_idx + 1,
         text: `.${value_inject}set(`,
         anchor: '['
      });

      const assertion = is_non_null ? '!' : '';

      this.transformations.push({
         start: close_idx,
         end: (n.right as swc.MemberExpression).span.start - this.ctx.file_span_start,
         text: `, ${obj_text}.${value_inject}get(${prop_text})${assertion} ${op} `,
         anchor: ']'
      });

      const rhs_end = (n.right as swc.MemberExpression).span.end - this.ctx.file_span_start;

      this.transformations.push({
         start: rhs_end,
         end: rhs_end,
         text: ')',
         anchor: ''
      });
   }
}