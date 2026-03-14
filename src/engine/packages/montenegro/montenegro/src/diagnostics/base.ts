'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/diagnostics/base.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroContext } from '@eldritch-engine/type-utils/montenegro/context';
import type { Diagnostic, SourceCode, LabeledSpan } from '@eldritch-engine/type-utils/miette/protocol';

import { ErrorCode } from '@self/diagnostics/codes';

export abstract class MontenegroDiagnostic implements Diagnostic {
   ctx: IMontenegroContext;

   span: swc.Span;

   z_$source: SourceCode;
   z_$offset: number;
   z_$length: number;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span
   ) {
      this.ctx = ctx;
      this.span = span;

      this.z_$source = ctx.z_$get_active_named_source();

      const start_offset = Math.max(0, span.start - ctx.ast_start_offset);
      const end_offset = Math.max(0, span.end - ctx.ast_start_offset);

      this.z_$offset = start_offset;
      this.z_$length = Math.max(1, end_offset - start_offset);
   }

   abstract message(): string;
   abstract code(): ErrorCode;

   source_code(): SourceCode | undefined {
      return this.z_$source;
   }

   labels(): LabeledSpan[] {
      return [
         {
            label: this.z_$get_primary_label_text(),
            offset: this.z_$offset,
            length: this.z_$length,
            primary: true
         }
      ];
   }

   z_$get_primary_label_text(): string {
      return 'here';
   }
}