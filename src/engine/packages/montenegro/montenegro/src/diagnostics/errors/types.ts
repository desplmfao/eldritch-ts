'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/diagnostics/errors/types.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroContext } from '@eldritch-engine/type-utils/montenegro/context';
import { Valtype } from '@eldritch-engine/type-utils/montenegro/wasm';

import { Severity, type Diagnostic } from '@eldritch-engine/type-utils/miette/protocol';

import { MontenegroDiagnostic } from '@self/diagnostics/base';
import { ErrorCode } from '@self/diagnostics/codes';

import { valtype_to_string } from '@self/analyzer/utilities';

export class ExplicitAnyForbiddenError extends MontenegroDiagnostic {
   code(): ErrorCode {
      return ErrorCode.E201_ExplicitAnyForbidden;
   }

   message(): string {
      return `explicit usage of 'any' or 'unknown' is forbidden`;
   }

   help(): string {
      return `montenegro requires strict typing. please specify a concrete type`;
   }
}

export class TypeMismatchError extends MontenegroDiagnostic {
   expected: string;
   actual: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      expected: Valtype | string,
      actual: Valtype | string
   ) {
      super(ctx, span);

      this.expected = typeof expected === 'string'
         ? expected
         : valtype_to_string(expected);

      this.actual = typeof actual === 'string'
         ? actual
         : valtype_to_string(actual);
   }

   code(): ErrorCode {
      return ErrorCode.E202_TypeMismatch;
   }

   message(): string {
      return `type mismatch: expected '${this.expected}', but found '${this.actual}'`;
   }

   help(): string {
      return `ensure the expression results in the correct type, or use an explicit cast 'as ${this.expected}' if conversion is safe`;
   }
}

export class MissingTypeAnnotationError extends MontenegroDiagnostic {
   variable_name: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //s
      variable_name: string
   ) {
      super(ctx, span);

      this.variable_name = variable_name;
   }

   code(): ErrorCode {
      return ErrorCode.E203_MissingTypeAnnotation;
   }

   message(): string {
      return `variable '${this.variable_name}' must have an explicit type annotation or an initializer`;
   }

   help(): string {
      return `example: let ${this.variable_name}: i32;`;
   }
}

export class TypeInferenceFailedError extends MontenegroDiagnostic {
   symbol_name: string;
   reason?: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      symbol_name: string,
      reason?: string
   ) {
      super(ctx, span);

      this.symbol_name = symbol_name;
      this.reason = reason;
   }

   code(): ErrorCode {
      return ErrorCode.E204_TypeInferenceFailed;
   }

   message(): string {
      if (this.reason) {
         return `failed to infer type for '${this.symbol_name}': ${this.reason}`;
      }

      return `failed to infer type for '${this.symbol_name}'`;
   }
}

export class InterfaceNotImplementedError extends MontenegroDiagnostic {
   class_name: string;
   interface_name: string;
   reason: string;

   prop_location?: {
      file: string;
      start: number;
      end: number;
      message: string;
   };

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      class_name: string,
      interface_name: string,
      reason: string,
      //
      prop_location?: {
         file: string;
         start: number;
         end: number;
         message: string;
      }
   ) {
      super(ctx, span);

      this.class_name = class_name;
      this.interface_name = interface_name;
      this.reason = reason;
      this.prop_location = prop_location;
   }

   code(): ErrorCode {
      return ErrorCode.E205_InterfaceNotImplemented;
   }

   message(): string {
      return `class '${this.class_name}' fails to implement interface '${this.interface_name}': ${this.reason}`;
   }

   related(): Diagnostic[] | undefined {
      if (this.prop_location) {
         const { file, start, end, message } = this.prop_location;

         const source = this.ctx.get_source_for_file(file);

         if (source) {
            return [{
               message: () => message,
               severity: () => Severity.Info,
               source_code: () => source,
               labels: () => [{
                  label: 'defined here',
                  primary: true,
                  offset: start,
                  length: end - start
               }]
            }];
         }
      }

      return;
   }
}

export class UnsupportedTypeError extends MontenegroDiagnostic {
   type_name: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      type_name: string
   ) {
      super(ctx, span);

      this.type_name = type_name;
   }

   code(): ErrorCode {
      return ErrorCode.E206_UnsupportedType;
   }

   message(): string {
      return `unsupported type in this context: '${this.type_name}'`;
   }
}

export class ExpressionNoValueError extends MontenegroDiagnostic {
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
      return ErrorCode.E207_ExpressionNoValue;
   }

   message(): string {
      return `${this.context_desc} expression did not result in a value (type is void)`;
   }
}

export class GenericSpecializationFailedError extends MontenegroDiagnostic {
   reason: string;
   param_name?: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      reason: string,
      param_name?: string
   ) {
      super(ctx, span);

      this.reason = reason;
      this.param_name = param_name;
   }

   code(): ErrorCode {
      return ErrorCode.E208_GenericSpecializationFailed;
   }

   message(): string {
      if (this.param_name) {
         return `cannot specialize generic '${this.param_name}': ${this.reason}`;
      }

      return `generic specialization failed: ${this.reason}`;
   }
}

export class MissingGenericArgumentError extends MontenegroDiagnostic {
   param_name: string;

   constructor(
      ctx: IMontenegroContext,
      //
      span: swc.Span,
      //
      param_name: string
   ) {
      super(ctx, span);
      this.param_name = param_name;
   }

   code(): ErrorCode {
      return ErrorCode.E209_MissingGenericArgument;
   }

   message(): string {
      return `generic type parameter '${this.param_name}' must be explicitly provided or satisfied by an argument type`;
   }
}

export class ImplicitThisError extends MontenegroDiagnostic {
   code(): ErrorCode {
      return ErrorCode.E109_ImplicitThis;
   }

   message(): string {
      return `'this' implicitly has type 'any' because it does not have a class context`;
   }
}