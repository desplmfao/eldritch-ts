'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-meitte/src/report.ts
 */

import { Severity, type Diagnostic } from '@eldritch-engine/type-utils/miette/protocol';

import { GraphicalReportHandler, type GraphicalReportHandlerOptions } from '@self/handler/graphical';
import { JSONReportHandler } from '@self/handler/json';
import { NarratableReportHandler } from '@self/handler/narratable';

export type ReportFormat = 'graphical' | 'json' | 'narratable';

export interface ReportRenderOptions {
   /** */
   format?: ReportFormat;
   /** */
   min_severity?: Severity;
}

/** a collection of diagnostics that can be rendered using various handlers */
export class Report {
   readonly diagnostics: Diagnostic[] = [];

   graphical_handler: GraphicalReportHandler;
   json_handler: JSONReportHandler;
   narratable_handler: NarratableReportHandler;

   constructor(
      options?: GraphicalReportHandlerOptions
   ) {
      this.graphical_handler = new GraphicalReportHandler(options);
      this.json_handler = new JSONReportHandler();
      this.narratable_handler = new NarratableReportHandler();
   }

   /** adds a diagnostic to the collection */
   add(diagnostic: Diagnostic): void {
      this.diagnostics.push(diagnostic);
   }

   /** returns true if the collection contains any error-level diagnostics */
   has_errors(): boolean {
      return this.diagnostics
         .some((d) => {
            const sev = d.severity?.() ?? Severity.Error;

            return sev === Severity.Error;
         });
   }

   /** clears all diagnostics from the report */
   clear(): void {
      this.diagnostics.length = 0;
   }

   /** 
    * renders all diagnostics into a single string using the specified format
    * 
    * defaults to 'graphical'
    */
   render(
      options_or_format: ReportFormat | ReportRenderOptions = 'graphical'
   ): string {
      const options: ReportRenderOptions = typeof options_or_format === 'string'
         ? { format: options_or_format }
         : options_or_format;

      const format = options.format ?? 'graphical';
      const min_severity = options.min_severity ?? Severity.Advice;

      const filtered = this.diagnostics.filter(d => (d.severity?.() ?? Severity.Error) >= min_severity);

      if (filtered.length === 0) {
         return '';
      }

      const separator = format === 'json'
         ? ','
         : '\n' + '-'.repeat(40) + '\n';

      const outputs = filtered
         .map((d) => {
            switch (format) {
               case 'json': {
                  return this.json_handler.render(d);
               }

               case 'narratable': {
                  return this.narratable_handler.render(d);
               }

               case 'graphical':
               default: {
                  return this.graphical_handler.render(d);
               }
            }
         });

      if (format === 'json') {
         return `[\n${outputs.join(separator)}\n]`;
      }

      return outputs.join(separator);
   }

   /** outputs the report to the console */
   print(
      optionsOrFormat: ReportFormat | ReportRenderOptions = 'graphical'
   ): void {
      if (this.diagnostics.length === 0) {
         return;
      }

      const output = this.render(optionsOrFormat);

      if (output) {
         console.info(output);
      }
   }
}