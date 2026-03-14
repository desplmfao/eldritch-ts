'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/diagnostics/errors/syntax.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroContext } from '@eldritch-engine/type-utils/montenegro/context';

import { MontenegroDiagnostic } from '@self/diagnostics/base';
import { ErrorCode } from '@self/diagnostics/codes';

export class UnsupportedFeatureError extends MontenegroDiagnostic {
   feature_name: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      feature_name: string
   ) {
      super(ctx, span);

      this.feature_name = feature_name;
   }

   code(): ErrorCode {
      return ErrorCode.E101_UnsupportedFeature;
   }

   message(): string {
      return `unsupported feature: ${this.feature_name}`;
   }
}

export class ComputedPropertyUnsupportedError extends MontenegroDiagnostic {
   code(): ErrorCode {
      return ErrorCode.E102_ComputedPropertyUnsupported;
   }

   message(): string {
      return `computed property access/assignment is not supported`;
   }

   help(): string {
      return `use static property names or a Map if dynamic access is required`;
   }
}

export class IllegalTopLevelStatementError extends MontenegroDiagnostic {
   stmt_type: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      stmt_type: string
   ) {
      super(ctx, span);

      this.stmt_type = stmt_type;
   }

   code(): ErrorCode {
      return ErrorCode.E103_IllegalTopLevelStatement;
   }

   message(): string {
      return `forbidden top level logic: statement type '${this.stmt_type}' is only allowed inside functions`;
   }
}

export class IllegalControlFlowError extends MontenegroDiagnostic {
   stmt_type: 'break' | 'continue';

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      stmt_type: 'break' | 'continue'
   ) {
      super(ctx, span);

      this.stmt_type = stmt_type;
   }

   code(): ErrorCode {
      return ErrorCode.E104_IllegalControlFlow;
   }

   message(): string {
      return `illegal ${this.stmt_type} statement: not inside a loop${this.stmt_type === 'break' ? ' or switch' : ''}`;
   }
}

export class InvalidSuperCallError extends MontenegroDiagnostic {
   reason: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      reason: string
   ) {
      super(ctx, span);

      this.reason = reason;
   }

   code(): ErrorCode {
      return ErrorCode.E105_InvalidSuperCall;
   }

   message(): string {
      return `invalid super call: ${this.reason}`;
   }
}

export class DuplicateSuperCallError extends MontenegroDiagnostic {
   code(): ErrorCode {
      return ErrorCode.E106_DuplicateSuperCall;
   }

   message(): string {
      return `'super()' has already been called in this constructor`;
   }
}

export class SuperNotCalledError extends MontenegroDiagnostic {
   code(): ErrorCode {
      return ErrorCode.E107_SuperNotCalled;
   }

   message(): string {
      return `constructors in derived classes must call super() before accessing 'this'`;
   }
}

export class DuplicateDefinitionError extends MontenegroDiagnostic {
   identifier: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      identifier: string
   ) {
      super(ctx, span);

      this.identifier = identifier;
   }

   code(): ErrorCode {
      return ErrorCode.E108_DuplicateDefinition;
   }

   message(): string {
      return `duplicate definition detected for '${this.identifier}'`;
   }
}