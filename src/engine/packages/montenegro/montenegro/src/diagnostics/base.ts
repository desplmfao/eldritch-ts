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