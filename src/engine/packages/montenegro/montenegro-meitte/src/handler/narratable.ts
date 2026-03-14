'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-meitte/src/handler/narratable.ts
 */

import { Severity, type Diagnostic, type LabeledSpan, type SourceCode } from '@eldritch-engine/type-utils/miette/protocol';

export class NarratableReportHandler {
   context_lines = 1;

   render(diagnostic: Diagnostic): string {
      let output = '';

      output += `${diagnostic.message()}\n`;

      const severity = diagnostic.severity?.() ?? Severity.Error;

      output += `   diagnostic severity: ${Severity[severity].toLowerCase()}\n`;

      let cause = diagnostic.diagnostic_source?.();

      while (cause) {
         const is_diag = 'message' in cause
            && typeof cause.message === 'function';

         output += `   caused by: ${is_diag
            ? (cause as Diagnostic).message()
            : (cause as Error).message
            }\n`;

         if (is_diag) {
            cause = (cause as Diagnostic).diagnostic_source?.();
         } else {
            cause = (cause as Error).cause as Error;
         }
      }

      const source = diagnostic.source_code?.();
      const labels = diagnostic.labels?.();

      if (
         source
         && labels
      ) {
         output += this.render_snippets(source, labels);
      }

      const help = diagnostic.help?.();

      if (help) {
         output += `diagnostic help: ${help}\n`;
      }

      const suggestions = diagnostic.suggestions?.();

      if (
         suggestions
         && suggestions.length > 0
      ) {
         output += `suggestions:\n`;

         for (const s of suggestions) {
            output += `   - ${s.message}: replace code with "${s.replacement}"\n`;
         }
      }

      const code = diagnostic.code?.();

      if (code) {
         output += `diagnostic code: ${code}\n`;
      }

      const url = diagnostic.url?.();

      if (url) {
         output += `for more details, see:\n${url}\n`;
      }

      return output;
   }

   render_snippets(
      source: SourceCode,
      //
      labels: LabeledSpan[]
   ): string {
      let output = '';

      for (const label of labels) {
         const contents = source.read_span(label, this.context_lines, this.context_lines);

         if (!contents) {
            continue;
         }

         output += `begin snippet`;

         if (contents.name) output += ` for ${contents.name}`;

         output += ` starting at line ${contents.span_line + 1}, column ${contents.span_column + 1}\n\n`;

         const lines = contents.data.split(/\r?\n/);

         for (let i = 0; i < lines.length; i++) {
            output += `snippet line ${contents.line + i + 1}: ${lines[i]}\n`;

            if (label.label) {
               output += `   label: ${label.label}\n`;
            }
         }
      }

      return output;
   }
}