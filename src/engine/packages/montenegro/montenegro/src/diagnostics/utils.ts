'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/diagnostics/utils.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroContext } from '@eldritch-engine/type-utils/montenegro/context';
import type { LabeledSpan } from '@eldritch-engine/type-utils/miette/protocol';

export interface RelativeSpan {
   /** */
   offset: number;
   /** */
   length: number;
}

/** converts an absolute swc span into a file-relative offset based on the context's ast start offset */
export function get_relative_span(
   ctx: IMontenegroContext,
   //
   span: swc.Span
): RelativeSpan {
   const start_offset = Math.max(0, span.start - ctx.ast_start_offset);
   const end_offset = Math.max(0, span.end - ctx.ast_start_offset);
   const length = Math.max(1, end_offset - start_offset);

   return {
      offset: start_offset,
      length: length
   };
}

/** creates a primary labeled span for a diagnostic */
export function create_primary_label(
   ctx: IMontenegroContext,
   //
   span: swc.Span,
   //
   label: string = 'here'
): LabeledSpan {
   const rel = get_relative_span(ctx, span);

   return {
      label,
      offset: rel.offset,
      length: rel.length,
      primary: true
   };
}

/** creates a secondary (context) labeled span for a diagnostic */
export function create_secondary_label(
   ctx: IMontenegroContext,
   //
   span: swc.Span,
   //
   label: string
): LabeledSpan {
   const rel = get_relative_span(ctx, span);

   return {
      label,
      offset: rel.offset,
      length: rel.length,
      primary: false
   };
}