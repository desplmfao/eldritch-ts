'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-meitte/src/handler/json.ts
 */

import { Severity, type Diagnostic, type SourceCode } from '@eldritch-engine/type-utils/miette/protocol';

export class JSONReportHandler {
   render(diagnostic: Diagnostic): string {
      return JSON.stringify(this.render_to_object(diagnostic, diagnostic.source_code?.()), null, 3);
   }

   render_to_object(diagnostic: Diagnostic, parent_src?: SourceCode): object {
      const src = diagnostic.source_code?.() ?? parent_src;
      const severity = diagnostic.severity?.() ?? Severity.Error;

      // TODO: type this
      const obj: any = {
         message: diagnostic.message(),
         code: diagnostic.code?.() ?? null,
         severity: Severity[severity].toLowerCase(),
         help: diagnostic.help?.() ?? null,
         url: diagnostic.url?.() ?? null,
         labels: [],
         causes: [],
         related: [],
         suggestions: []
      };

      const labels = diagnostic.labels?.();

      if (labels) {
         obj.labels = labels.map(l => ({
            label: l.label ?? null,
            offset: l.offset,
            length: l.length,
            primary: l.primary
         }));
      }

      const suggestions = diagnostic.suggestions?.();

      if (suggestions) {
         obj.suggestions = suggestions
            .map((s) => ({
               message: s.message,
               replacement: s.replacement,
               span: {
                  offset: s.span.offset,
                  length: s.span.length
               }
            }));
      }

      let cause = diagnostic.diagnostic_source?.();

      while (cause) {
         const is_diag = 'message' in cause
            && typeof cause.message === 'function';

         obj.causes.push(
            is_diag
               ? (cause as Diagnostic).message()
               : (cause as Error).message
         );

         if (is_diag) {
            cause = (cause as Diagnostic).diagnostic_source?.();
         } else {
            cause = (cause as Error).cause as Error;
         }
      }

      const related = diagnostic.related?.();

      if (related) {
         obj.related = related.map(r => this.render_to_object(r, src));
      }

      if (src) {
         obj.filename = src.name ?? null;
      }

      return obj;
   }
}