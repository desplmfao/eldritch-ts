'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/diagnostics/errors/resolution.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroContext } from '@eldritch-engine/type-utils/montenegro/context';

import { MontenegroDiagnostic } from '@self/diagnostics/base';
import { ErrorCode } from '@self/diagnostics/codes';

export class UndefinedSymbolError extends MontenegroDiagnostic {
   symbol_name: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      symbol_name: string
   ) {
      super(ctx, span);

      this.symbol_name = symbol_name;
   }

   code(): ErrorCode {
      return ErrorCode.E301_UndefinedSymbol;
   }

   message(): string {
      return `undefined identifier: '${this.symbol_name}'`;
   }
}

export class ResolutionFailedError extends MontenegroDiagnostic {
   target: string;
   reason?: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      target: string,
      reason?: string
   ) {
      super(ctx, span);

      this.target = target;
      this.reason = reason;
   }

   code(): ErrorCode {
      return ErrorCode.E302_ResolutionFailed;
   }

   message(): string {
      if (this.reason) {
         return `resolution failed for '${this.target}': ${this.reason}`;
      }

      return `failed to resolve '${this.target}'`;
   }
}

export class MemberNotFoundError extends MontenegroDiagnostic {
   member_name: string;
   type_name: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      member_name: string,
      type_name: string
   ) {
      super(ctx, span);

      this.member_name = member_name;
      this.type_name = type_name;
   }

   code(): ErrorCode {
      return ErrorCode.E303_MemberNotFound;
   }

   message(): string {
      return `member '${this.member_name}' not found on type '${this.type_name}'`;
   }
}

export class MissingConstructorError extends MontenegroDiagnostic {
   class_name: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      class_name: string
   ) {
      super(ctx, span);

      this.class_name = class_name;
   }

   code(): ErrorCode {
      return ErrorCode.E304_MissingConstructor;
   }

   message(): string {
      return `constructor not found for class '${this.class_name}'`;
   }
}

export class MemberCollisionError extends MontenegroDiagnostic {
   member_name: string;
   class_name: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      member_name: string,
      class_name: string
   ) {
      super(ctx, span);

      this.member_name = member_name;
      this.class_name = class_name;
   }

   code(): ErrorCode {
      return ErrorCode.E305_MemberCollision;
   }

   message(): string {
      return `collision detected: member '${this.member_name}' exists as both a data property and an accessor in class '${this.class_name}'`;
   }
}

export class InvalidOverrideError extends MontenegroDiagnostic {
   member_name: string;
   class_name: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      member_name: string,
      class_name: string
   ) {
      super(ctx, span);
      this.member_name = member_name;
      this.class_name = class_name;
   }

   code(): ErrorCode {
      return ErrorCode.E306_InvalidOverride;
   }

   message(): string {
      return `member '${this.member_name}' in class '${this.class_name}' is marked with 'override' but no matching member was found in the parent hierarchy`;
   }
}

export class SignatureResolutionFailedError extends MontenegroDiagnostic {
   identifier: string;
   reason: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      identifier: string,
      reason: string
   ) {
      super(ctx, span);

      this.identifier = identifier;
      this.reason = reason;
   }

   code(): ErrorCode {
      return ErrorCode.E307_SignatureResolutionFailed;
   }

   message(): string {
      return `failed to resolve function signature for '${this.identifier}': ${this.reason}`;
   }
}