'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/diagnostics/errors/access.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroContext } from '@eldritch-engine/type-utils/montenegro/context';
import { Valtype } from '@eldritch-engine/type-utils/montenegro/wasm';

import { MontenegroDiagnostic } from '@self/diagnostics/base';
import { ErrorCode } from '@self/diagnostics/codes';

import { valtype_to_string } from '@self/analyzer/utilities';

export class ReadonlyAssignmentError extends MontenegroDiagnostic {
   target_name: string;
   context_hint?: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      target_name: string,
      context_hint?: string
   ) {
      super(ctx, span);

      this.target_name = target_name;
      this.context_hint = context_hint;
   }

   code(): ErrorCode {
      return ErrorCode.E401_ReadonlyAssignment;
   }

   message(): string {
      return `cannot assign to readonly property/variable '${this.target_name}'${this.context_hint ? ` ${this.context_hint}` : ''}`;
   }
}

export class PrivateMemberAccessError extends MontenegroDiagnostic {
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
      return ErrorCode.E402_PrivateMemberAccess;
   }

   message(): string {
      return `property '${this.member_name}' is private to class '${this.class_name}'`;
   }
}

export class ProtectedMemberAccessError extends MontenegroDiagnostic {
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
      return ErrorCode.E403_ProtectedMemberAccess;
   }

   message(): string {
      return `property '${this.member_name}' is protected and only accessible within class '${this.class_name}' and its subclasses`;
   }
}

export class ProtectedNameViolationError extends MontenegroDiagnostic {
   name: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      name: string
   ) {
      super(ctx, span);

      this.name = name;
   }

   code(): ErrorCode {
      return ErrorCode.E404_ProtectedNameViolation;
   }

   message(): string {
      return `cannot declare symbol '${this.name}': name is protected/reserved`;
   }
}

export class ShadowingProtectedGlobalError extends MontenegroDiagnostic {
   name: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      name: string
   ) {
      super(ctx, span);
      this.name = name;
   }

   code(): ErrorCode {
      return ErrorCode.E405_ShadowingProtectedGlobal;
   }

   message(): string {
      return `declaration '${this.name}' shadows a protected global variable`;
   }
}

export class MissingSetterError extends MontenegroDiagnostic {
   property_name: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      property_name: string
   ) {
      super(ctx, span);
      this.property_name = property_name;
   }

   code(): ErrorCode {
      return ErrorCode.E406_MissingSetter;
   }

   message(): string {
      return `cannot assign to property '${this.property_name}' because it has no setter`;
   }
}

export class InvalidMemberAccessTargetError extends MontenegroDiagnostic {
   actual_type: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      actual_type: string | Valtype
   ) {
      super(ctx, span);

      this.actual_type = typeof actual_type === 'number'
         ? valtype_to_string(actual_type)
         : actual_type;
   }

   code(): ErrorCode {
      return ErrorCode.E407_InvalidMemberAccessTarget;
   }

   message(): string {
      return `member access only supported on class/interface instances, got '${this.actual_type}'`;
   }
}

export class UnsafeOptionalAccessError extends MontenegroDiagnostic {
   property_name: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      property_name: string
   ) {
      super(ctx, span);

      this.property_name = property_name;
   }

   code(): ErrorCode {
      return ErrorCode.E408_UnsafeOptionalAccess;
   }

   message(): string {
      return `unsafe access to optional property '${this.property_name}': field has no default value`;
   }

   help(): string {
      return `use optional chaining (?.) or define a default value in the class definition`;
   }
}

export class InvalidAssignmentTargetError extends MontenegroDiagnostic {
   code(): ErrorCode {
      return ErrorCode.E409_InvalidAssignmentTarget;
   }

   message(): string {
      return `unsupported assignment target: only identifiers or simple member expressions are allowed`;
   }
}

export class UnsupportedOperationError extends MontenegroDiagnostic {
   operation: string;
   type_name?: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      operation: string,
      type_name?: string | Valtype
   ) {
      super(ctx, span);

      this.operation = operation;

      if (type_name) {
         this.type_name = typeof type_name === 'number'
            ? valtype_to_string(type_name)
            : type_name;
      }
   }

   code(): ErrorCode {
      return ErrorCode.E410_UnsupportedOperation;
   }

   message(): string {
      if (this.type_name) {
         return `${this.operation} not supported for type '${this.type_name}'`;
      }

      return `${this.operation} not supported`;
   }
}

export class ShadowingViolationError extends MontenegroDiagnostic {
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
      return ErrorCode.E405_ShadowingProtectedGlobal; // should this be a separate error code? it's basically the same error
   }

   message(): string {
      return `member '${this.member_name}' in class '${this.class_name}' shadows a parent member but is not marked with 'override'`;
   }
}