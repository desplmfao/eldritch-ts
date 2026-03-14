'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-meitte/src/handler/graphical.ts
 */

import { Severity, type Diagnostic, type SourceCode, type SourceSpan, type LabeledSpan, type SpanContents } from '@eldritch-engine/type-utils/miette/protocol';
import { default_logger } from '@eldritch-engine/logger-core/logger';

import { get_default_theme, type MietteTheme, get_severity_style } from '@self/handler/theme';
import { BlankHighlighter, type Highlighter } from '@self/handler/highlighter';

export interface GraphicalReportHandlerOptions {
   /** */
   readonly width?: number;
   /** */
   readonly theme?: MietteTheme;
   /** */
   readonly context_lines?: number;
   /** */
   readonly tab_width?: number;
   /** */
   readonly with_cause_chain?: boolean;
   /** */
   readonly footer?: string;
   /** */
   readonly highlighter?: Highlighter;
}

interface FancySpan {
   /** */
   label?: string;
   /** */
   span: SourceSpan;
   /** */
   style: string;
}

interface Line {
   /** */
   line_number: number;
   /** */
   offset: number;
   /** */
   length: number;
   /** */
   text: string;
}

export class GraphicalReportHandler {
   readonly options: Required<GraphicalReportHandlerOptions>;
   readonly parser = default_logger.inline_parser;

   constructor(options: GraphicalReportHandlerOptions = {}) {
      this.options = {
         width: options.width ?? 80,
         theme: options.theme ?? get_default_theme(),
         context_lines: options.context_lines ?? 1,
         tab_width: options.tab_width ?? 4,
         with_cause_chain: options.with_cause_chain ?? true,
         footer: options.footer ?? '',
         highlighter: options.highlighter ?? new BlankHighlighter()
      };
   }

   render(diagnostic: Diagnostic): string {
      let output = '';

      output += this.render_header(diagnostic);
      output += this.render_causes(diagnostic);
      output += this.render_snippets(diagnostic);
      output += this.render_footer(diagnostic);
      output += this.render_suggestions(diagnostic);
      output += this.render_related(diagnostic);

      return output;
   }

   render_header(diagnostic: Diagnostic): string {
      const severity = diagnostic.severity?.() ?? Severity.Error;
      const style = get_severity_style(severity, this.options.theme.styles);
      const code = diagnostic.code?.();

      let header = '';

      if (code) {
         header += this.parser.apply_style(code, style);

         const url = diagnostic.url?.();

         if (url) {
            header += ` (${this.parser.apply_style(url, this.options.theme.styles.link)})`;
         }

         header += '\n\n';
      }

      return header;
   }

   render_causes(diagnostic: Diagnostic): string {
      const severity = diagnostic.severity?.() ?? Severity.Error;
      const style = get_severity_style(severity, this.options.theme.styles);

      const icon = severity === Severity.Error
         ? this.options.theme.characters.error
         : severity === Severity.Warning
            ? this.options.theme.characters.warning
            : this.options.theme.characters.advice;

      let output = `  ${this.parser.apply_style(icon, style)} ${diagnostic.message()}\n`;

      if (!this.options.with_cause_chain) {
         return output;
      }

      let cause = diagnostic.diagnostic_source?.();

      while (cause) {
         const is_diag = 'message' in cause
            && typeof cause.message === 'function';

         const msg = is_diag
            ? (cause as Diagnostic).message()
            : (cause as Error).message;

         const lbot = this.options.theme.characters.lbot;
         const hbar = this.options.theme.characters.hbar;
         const rarrow = this.options.theme.characters.rarrow;

         const prefix = this.parser.apply_style(`  ${lbot}${hbar}${rarrow} `, style);

         output += `${prefix}${msg}\n`;

         if (is_diag) {
            cause = (cause as Diagnostic).diagnostic_source?.();
         } else {
            cause = (cause as Error).cause as Error;
         }
      }

      return output;
   }

   render_footer(diagnostic: Diagnostic): string {
      const help = diagnostic.help?.();

      if (!help) {
         return '';
      }

      const style = this.options.theme.styles.help;

      return `\n  ${this.parser.apply_style('help:', style)} ${help}\n`;
   }

   render_suggestions(diagnostic: Diagnostic): string {
      let output = '';

      const suggestions = diagnostic.suggestions?.();

      if (
         !suggestions
         || suggestions.length === 0
      ) {
         return output;
      }

      const style = this.options.theme.styles.advice;

      for (const suggestion of suggestions) {
         output += `\n  ${this.parser.apply_style('suggestion:', style)} ${suggestion.message}\n`;

         const replacement_preview = suggestion.replacement
            .split('\n')
            .map((line) => `   ${line}`)
            .join('\n');

         if (replacement_preview) {
            output += this.parser.apply_style(replacement_preview, 'dim') + '\n';
         }
      }

      return output;
   }

   render_related(diagnostic: Diagnostic): string {
      const related = diagnostic.related?.();

      if (
         !related
         || related.length === 0
      ) {
         return '';
      }

      let output = '\n';

      for (const rel of related) {
         output += this.render(rel);
      }

      return output;
   }

   render_snippets(diagnostic: Diagnostic): string {
      const source = diagnostic.source_code?.();
      const labels = diagnostic.labels?.();

      if (
         !source
         || !labels
         || labels.length === 0
      ) {
         return '';
      }

      const sorted_labels = [...labels].sort((a, b) => a.offset - b.offset);
      const contexts: { label: LabeledSpan, contents: SpanContents; }[] = [];

      for (const label of sorted_labels) {
         const contents = source.read_span(label, this.options.context_lines, this.options.context_lines);

         if (!contents) {
            continue;
         }

         if (contexts.length === 0) {
            contexts.push({
               label,
               contents
            });

            continue;
         }

         const last = contexts[contexts.length - 1]!;
         if (last.contents.line + last.contents.line_count >= contents.line) {
            const start = Math.min(last.label.offset, label.offset);
            const end = Math.max(last.label.offset + last.label.length, label.offset + label.length);

            const new_span: SourceSpan = {
               offset: start,
               length: end - start
            };

            const merged_contents = source.read_span(new_span, this.options.context_lines, this.options.context_lines);

            if (merged_contents) {
               contexts.pop();
               contexts.push({
                  label: {
                     ...label,
                     offset: start,
                     length: end - start,
                     primary: last.label.primary || label.primary
                  },
                  contents: merged_contents
               });

               continue;
            }
         }

         contexts.push({
            label,
            contents
         });
      }

      let output = '';

      for (const ctx of contexts) {
         output += this.render_context(source, ctx.label, sorted_labels);
      }

      return output;
   }

   render_context(
      source: SourceCode,
      context: LabeledSpan,
      all_labels: LabeledSpan[]
   ): string {
      const contents = source.read_span(context, this.options.context_lines, this.options.context_lines);

      if (!contents) {
         return '';
      }

      const lines = this.get_lines(contents);
      const linum_width = lines[lines.length - 1]!.line_number.toString().length;

      const fancy_labels: FancySpan[] = all_labels
         .map((l, i) => ({
            label: l.label,
            span: l,
            style: this.options.theme.styles.highlights[i % this.options.theme.styles.highlights.length]!
         }));

      let output = '';
      const chars = this.options.theme.characters;

      const header_indent = ' '.repeat(linum_width + 2);

      output += `${header_indent}${this.parser.apply_style(chars.ltop + chars.hbar, 'dim')}`;

      if (contents.name) {
         output += `[${this.parser.apply_style(`${contents.name}:${contents.span_line + 1}:${contents.span_column + 1}`, this.options.theme.styles.link)}]\n`;
      } else {
         output += `${chars.hbar.repeat(3)}\n`;
      }

      const h_state = this.options.highlighter.start_highlighter_state(contents);

      for (const line of lines) {
         output += ` ${line.line_number.toString().padStart(linum_width, ' ')} ${this.parser.apply_style(chars.vbar, 'dim')} `;
         output += h_state.highlight_line(line.text) + '\n';

         const line_labels = fancy_labels.filter(hl => this.span_applies(line, hl));

         if (line_labels.length > 0) {
            output += this.render_single_line_highlights(line, linum_width, line_labels);
         }
      }

      output += `${header_indent}${this.parser.apply_style(chars.lbot + chars.hbar.repeat(4), 'dim')}\n`;

      return output;
   }

   render_single_line_highlights(
      line: Line,
      linum_width: number,
      labels: FancySpan[]
   ): string {
      let output = ' '.repeat(linum_width + 2) + this.options.theme.characters.vbar_break + ' ';

      const sorted = [...labels].sort((a, b) => a.span.offset - b.span.offset);
      const chars = this.options.theme.characters;

      let underline = '';
      let current_col = 0;

      for (const hl of sorted) {
         const start_col = this.visual_offset(line, hl.span.offset);
         const end_col = this.visual_offset(line, hl.span.offset + hl.span.length);

         if (start_col > current_col) {
            underline += ' '.repeat(start_col - current_col);
         }

         const width = Math.max(1, end_col - start_col);
         let mark_sequence = '';

         if (hl.label) {
            mark_sequence = chars.underbar + chars.underline.repeat(width - 1);
         } else {
            mark_sequence = chars.underline.repeat(width);
         }

         underline += this.parser.apply_style(mark_sequence, hl.style);
         current_col = start_col + width;
      }

      output += underline + '\n';

      for (let i = sorted.length - 1; i >= 0; i--) {
         const hl = sorted[i]!;

         if (!hl.label) {
            continue;
         }

         output += ' '.repeat(linum_width + 2) + this.options.theme.characters.vbar_break + ' ';

         let label_row = '';

         const target_col = this.visual_offset(line, hl.span.offset);

         let col = 0;

         for (let j = 0; j < i; j++) {
            const inner = sorted[j]!;
            const inner_col = this.visual_offset(line, inner.span.offset);

            label_row += ' '.repeat(inner_col - col) + this.parser.apply_style(chars.vbar, inner.style);

            col = inner_col + 1;
         }

         label_row += ' '.repeat(target_col - col);
         label_row += this.parser.apply_style(`${chars.lbot}${chars.hbar.repeat(2)} ${hl.label}`, hl.style);

         output += label_row + '\n';
      }

      return output;
   }

   get_lines(contents: SpanContents): Line[] {
      const has_crlf = contents.data.includes('\r\n');
      const eol_len = has_crlf ? 2 : 1;

      const raw_lines = contents.data.split(/\r?\n/);

      let offset = contents.span.offset;

      return raw_lines
         .map((text, i) => {
            const line = {
               line_number: contents.line + i + 1,
               offset,
               length: text.length + eol_len,
               text
            };

            offset += line.length;

            return line;
         });
   }

   visual_offset(line: Line, offset: number): number {
      const relative = Math.max(0, offset - line.offset);
      const text_up_to = line.text.substring(0, relative);

      let width = 0;

      for (const char of text_up_to) {
         if (char === '\t') {
            width += this.options.tab_width - (width % this.options.tab_width);
         } else {
            width += 1;
         }
      }

      return width;
   }

   span_applies(line: Line, hl: FancySpan): boolean {
      const start = hl.span.offset;
      const end = hl.span.offset + hl.span.length;

      const line_start = line.offset;
      const line_end = line.offset + line.length;

      return (
         start >= line_start
         && start < line_end
      )
         || (
            end > line_start
            && end <= line_end
         )
         || (
            start < line_start
            && end > line_end
         );
   }
}