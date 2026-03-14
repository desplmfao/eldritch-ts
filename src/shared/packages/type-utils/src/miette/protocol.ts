'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/type-utils/src/miette/protocol.ts
 */

/** numeric representation of diagnostic severity levels */
export enum Severity {
   Advice = 0,
   Info = 1,
   Warning = 2,
   Error = 3
}

/** represents a contiguous range within a source file */
export interface SourceSpan {
   /** the starting byte offset */
   readonly offset: number;
   /** the length of the span in bytes */
   readonly length: number;
}

/** a span associated with a specific descriptive label */
export interface LabeledSpan extends SourceSpan {
   /** the label text to display near the code pointer */
   readonly label?: string;
   /** indicates if this is the primary cause of the diagnostic */
   readonly primary: boolean;
}

/** provides an abstraction over source content for diagnostic reporting */
export interface SourceCode {
   /** the human-readable name of the source */
   readonly name?: string;
   /** the raw string content of the source */
   readonly content: string;

   /** 
    * read the bytes for a specific span from this SourceCode, keeping a certain number of lines before and after the span as context
    */
   read_span(
      span: SourceSpan,
      context_lines_before: number,
      context_lines_after: number
   ): SpanContents | null;
}

/** contents of a SourceCode covered by a SourceSpan */
export interface SpanContents {
   /** reference to the data inside the associated span, in bytes */
   readonly data: string;
   /** SourceSpan representing the span actually covered by this result */
   readonly span: SourceSpan;
   /** the 0-indexed line where the context window begins */
   readonly line: number;
   /** the 0-indexed column where the context window begins */
   readonly column: number;
   /** the 0-indexed line where the actual error span begins */
   readonly span_line: number;
   /** the 0-indexed column where the actual error span begins */
   readonly span_column: number;
   /** total number of lines covered by this snippet */
   readonly line_count: number;
   /** optional human readable name (filename) */
   readonly name?: string;
   /** optional language name for syntax highlighting */
   readonly language?: string;
}

/** a structured code suggestion/fix */
export interface Suggestion {
   /** description of the suggestion */
   message: string;
   /** text to replace the span with */
   replacement: string;
   /** the span to replace */
   span: SourceSpan;
}

/** the core protocol for any object that can be reported as a diagnostic */
export interface Diagnostic {
   /** unique error code */
   code?(): string | undefined;
   /** severity level (defaults to Error) */
   severity?(): Severity | undefined;
   /** primary message describing the issue */
   message(): string;
   /** optional advice or help text */
   help?(): string | undefined;
   /** url for detailed explanation */
   url?(): string | undefined;
   /** source code object containing relevant snippets */
   source_code?(): SourceCode | undefined;
   /** code spans to be highlighted */
   labels?(): LabeledSpan[] | undefined;
   /** related diagnostics providing additional context */
   related?(): Diagnostic[] | undefined;
   /** the lower level cause of this error */
   diagnostic_source?(): Diagnostic | Error | undefined;
   /** list of code suggestions/fixes */
   suggestions?(): Suggestion[] | undefined;
}