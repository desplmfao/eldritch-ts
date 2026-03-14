'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-meitte/tests/narratable.test.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { Severity, type Diagnostic } from '@eldritch-engine/type-utils/miette/protocol';

import { NarratableReportHandler } from '@self/handler/narratable';
import { NamedSource } from '@self/source';

describe('NarratableReportHandler', () => {
   const handler = new NarratableReportHandler();

   it('should render a screen-reader friendly output', () => {
      const diag: Diagnostic = {
         message: () => 'something is broken',
         severity: () => Severity.Error
      };

      const result = handler.render(diag);
      expect(result).to_match(/something is broken/);
      expect(result).to_match(/diagnostic severity: error/);
   });

   it('should list causes sequentially', () => {
      const diag: Diagnostic = {
         message: () => 'fail',
         diagnostic_source: () => new Error('internal reason')
      };

      const result = handler.render(diag);
      expect(result).to_match(/caused by: internal reason/);
   });

   it('should describe snippets textually', () => {
      const source = new NamedSource('main.ts', 'let y = 20;');
      const diag: Diagnostic = {
         message: () => 'oops',
         source_code: () => source,
         labels: () => [{ offset: 4, length: 1, label: 'here', primary: true }]
      };

      const result = handler.render(diag);
      expect(result).to_match(/begin snippet for main\.ts/);
      expect(result).to_match(/starting at line 1, column 5/);
      expect(result).to_match(/label: here/);
   });
});