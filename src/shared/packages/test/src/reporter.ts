'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/test/src/reporter.ts
 */

import { Logger } from '@eldritch-engine/logger-core/logger';

import type { TestStats, FailureReport, TestReporterOptions, TestResultJson } from '@self/types';

export class TestReporter {
   stats: TestStats = {
      total: 0,
      passed: 0,
      failed: 0,
      duration_ms: 0,
   };

   failures: FailureReport[] = [];
   options: TestReporterOptions;

   start_time: number;
   logger: Logger;

   constructor(options: TestReporterOptions = {}) {
      this.options = options;
      this.start_time = performance.now();

      this.logger = new Logger({
         log_level: 1,
         use_prefix: false,
         have_time: false,
         force_ansi: 'auto'
      });
   }

   on_event(
      event: TestResultJson,
      file_context?: string
   ): void {
      if (event.type === 'test_end') {
         this.stats.total++;
         this.stats.duration_ms += event.duration_ms;

         if (event.status === 'pass') {
            this.stats.passed++;

            this.z_$handle_pass(event);
         } else {
            this.stats.failed++;

            const report: FailureReport = {
               file: file_context,
               test_name: event.name,
               suite: event.suite,
               error: event.error!,
            };

            this.failures.push(report);

            this.z_$handle_fail(report, event.duration_ms);
         }
      } else if (event.type === 'suite_error') {
         this.stats.failed++;

         const report: FailureReport = {
            file: file_context,
            test_name: 'before_all/after_all hook',
            suite: event.suite,
            error: event.error,
         };

         this.failures.push(report);

         this.z_$handle_fail(report, 0);
      }
   }

   z_$format_duration(ms: number): string {
      if (ms > 0 && ms < 0.01) {
         return ms.toFixed(5);
      }

      return ms.toFixed(2);
   }

   z_$handle_pass(event: Extract<TestResultJson, { type: 'test_end' }>): void {
      if (!this.options.deferred_mode) {
         const suite_str = event.suite.join(' %black_bright%>%r% ');
         const duration_str = `[${this.z_$format_duration(event.duration_ms)}ms]`;

         this.logger.info('', `%green%✓%r% %white%${suite_str}%r% %black_bright%>%r% %white%${event.name}%r% %black_bright%${duration_str}%r%`);
      }
   }

   z_$handle_fail(report: FailureReport, duration: number): void {
      if (!this.options.deferred_mode) {
         const suite_str = report.suite.join(' %black_bright%>%r% ');
         const duration_str = `[${this.z_$format_duration(duration)}ms]`;

         this.logger.info('', `%red%✗%r% %white%${suite_str}%r% %black_bright%>%r% %red%${report.test_name}%r% %black_bright%${duration_str}%r%`);
         this.logger.info('', `      %red%${report.error.message}%r%`);

         if (report.error.stack) {
            const stack_lines = report.error.stack
               .split('\n')
               .slice(1, 4)
               .join('\n');

            this.logger.info('', `%black_bright%${stack_lines}%r%`);
         }
      }
   }

   print_file_header(file_path: string, current_idx: number, total: number): void {
      if (!this.options.deferred_mode) {
         this.logger.info('', `\n%white%>>> running: ${file_path}%r%\n`);
      } else {
         this.logger.info('', `%black_bright%[${current_idx}/${total}] running ${file_path}...%r%`);
      }
   }

   print_file_status(failed: boolean): void {
      if (this.options.deferred_mode) {
         if (failed) {
            this.logger.info('', `   %red%FAILED%r%`);
         } else {
            this.logger.info('', `   %green%PASS%r%`);
         }
      }
   }

   print_summary(): boolean {
      const total_real_time = ((performance.now() - this.start_time) / 1000).toFixed(2);

      this.logger.info('', '\n---------------------------------------------------\n');
      this.logger.info('', `test run complete in ${total_real_time}s`);

      if (
         this.options.deferred_mode
         && this.failures.length > 0
      ) {
         this.logger.info('', `%bold%\n--- failure summary ---%r%`);

         for (const fail of this.failures) {
            const file_ctx = fail.file ? ` %black_bright%(${fail.file})%r%` : '';
            const suite_str = fail.suite.join(' > ');

            this.logger.info('', `\n%red%FAIL%r%${file_ctx}`);
            this.logger.info('', `  ${suite_str} > %bold%${fail.test_name}%r%`);
            this.logger.info('', `    %red%${fail.error.message}%r%`);

            if (fail.error.stack) {
               const stack_preview = fail.error.stack
                  .split('\n')
                  .slice(1, 6)
                  .join('\n');

               this.logger.info('', `%black_bright%${stack_preview}%r%`);
            }
         }

         this.logger.info('', '---------------------------------------------------\n');
      }

      if (this.stats.failed > 0) {
         this.logger.info(
            '',
            `%green%${this.stats.passed} passed%r%, %red%${this.stats.failed} failed%r%, ${this.stats.total} total`
         );

         return false;
      } else {
         this.logger.info('', `%green%all ${this.stats.total} tests passed!%r%`);

         return true;
      }
   }
}