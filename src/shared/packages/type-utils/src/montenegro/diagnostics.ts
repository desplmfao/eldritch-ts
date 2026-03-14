'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/type-utils/src/montenegro/diagnostics.ts
 */

import type { Diagnostic } from '@self/miette/protocol';

export interface IDiagnosticManager {
   /**
    * adds a diagnostic to the collection
    * 
    * implementations should handle deduplication and merging here
    */
   add(diagnostic: Diagnostic): void;

   /**
    * clears all collected diagnostics
    */
   clear(): void;

   /**
    * returns true if any accumulated diagnostics have a severity of Error
    */
   readonly has_errors: boolean;

   /**
    * the list of collected diagnostics
    */
   readonly items: Diagnostic[];
}