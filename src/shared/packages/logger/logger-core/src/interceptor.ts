'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/logger/logger-core/src/interceptor.ts
 */

import type { Logger } from '@self/logger';

type ConsoleMethod = 'log' | 'info' | 'warn' | 'error' | 'debug';

export class ConsoleInterceptor {
   z_$is_enabled = false;
   z_$logger: Logger;

   z_$original_methods: {
      [key in ConsoleMethod]?: (...args: any[]) => void
   } = {};

   constructor(logger: Logger) {
      this.z_$logger = logger;
   }

   enable(): void {
      if (this.z_$is_enabled) {
         return;
      }

      const methods_to_intercept: ConsoleMethod[] = ['log', 'info', 'warn', 'error', 'debug'];

      for (const method of methods_to_intercept) {
         if (typeof console[method] === 'function') {
            this.z_$original_methods[method] = console[method].bind(console);

            console[method] = (...args: any[]) => {
               this.z_$logger[method === 'log' ? 'info' : method]('global::console', ...args);
            };
         }
      }

      this.z_$is_enabled = true;
   }

   disable(): void {
      if (!this.z_$is_enabled) {
         return;
      }

      for (const method_key in this.z_$original_methods) {
         const method = method_key as ConsoleMethod;

         // @ts-expect-error
         console[method] = this.z_$original_methods[method];
      }

      this.z_$original_methods = {};
      this.z_$is_enabled = false;
   }
}