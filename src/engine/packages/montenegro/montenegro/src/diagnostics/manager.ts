'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/diagnostics/manager.ts
 */

import type { IMontenegroContext } from '@eldritch-engine/type-utils/montenegro/context';
import type { IDiagnosticManager } from '@eldritch-engine/type-utils/montenegro/diagnostics';
import { Severity, type Diagnostic } from '@eldritch-engine/type-utils/miette/protocol';

import type { MontenegroDiagnostic } from '@self/diagnostics/base';

export class DiagnosticManager implements IDiagnosticManager {
   ctx: IMontenegroContext;

   /** all collected diagnostics */
   items: Diagnostic[] = [];

   /** a set of hashes to prevent duplicate errors */
   z_$deduplication_set = new Set<string>();

   constructor(ctx: IMontenegroContext) {
      this.ctx = ctx;
   }

   add(diagnostic: Diagnostic): void {
      if (this.z_$is_duplicate(diagnostic)) {
         return;
      }

      this.items.push(diagnostic);
   }

   clear(): void {
      this.items = [];
      this.z_$deduplication_set.clear();
   }

   get has_errors(): boolean {
      return this.items
         .some((d) => (d.severity?.() ?? Severity.Error) === Severity.Error);
   }

   z_$is_duplicate(diagnostic: Diagnostic): boolean {
      if (
         diagnostic instanceof Object
         && 'span' in diagnostic
      ) {
         const monte_diag = diagnostic as MontenegroDiagnostic;

         const code = monte_diag.code();
         const span = monte_diag.span;

         let msg_hash = 0;

         const str = monte_diag.message();

         for (let i = 0; i < str.length; i++) {
            msg_hash = (Math.imul(31, msg_hash) + str.charCodeAt(i)) | 0;
         }

         const key = `${code}:${span.start}:${span.end}:${msg_hash}`;

         if (this.z_$deduplication_set.has(key)) {
            return true;
         }

         this.z_$deduplication_set.add(key);
      }

      return false;
   }
}