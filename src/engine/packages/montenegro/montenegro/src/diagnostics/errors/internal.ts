import type * as swc from '@swc/core/index';

import type { IMontenegroContext } from '@eldritch-engine/type-utils/montenegro/context';

import { MontenegroDiagnostic } from '@self/diagnostics/base';
import { ErrorCode } from '@self/diagnostics/codes';

export class InternalCompilerError extends MontenegroDiagnostic {
   details: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      details: string
   ) {
      super(ctx, span);

      this.details = details;
   }

   code(): ErrorCode {
      return ErrorCode.E001_InternalCompilerError;
   }

   message(): string {
      return `internal compiler error: ${this.details}`;
   }
}

export class StackUnderflowError extends MontenegroDiagnostic {
   context_desc: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      context_desc: string
   ) {
      super(ctx, span);

      this.context_desc = context_desc;
   }

   code(): ErrorCode {
      return ErrorCode.E002_StackUnderflow;
   }

   message(): string {
      return `stack underflow detected during ${this.context_desc}`;
   }

   help(): string {
      return `this is likely an issue with the compiler's instruction generation`;
   }
}