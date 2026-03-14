'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-meitte/tests/graphical.test.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import type { Diagnostic, LabeledSpan } from '@eldritch-engine/type-utils/miette/protocol';

import { GraphicalReportHandler } from '@self/handler/graphical';
import { NamedSource } from '@self/source';

describe('GraphicalReportHandler', () => {
   const handler = new GraphicalReportHandler();

   it('should render a basic diagnostic message', () => {
      const diag: Diagnostic = {
         message: () => 'something went wrong'
      };

      const result = handler.render(diag);

      expect(result).to_match(/something went wrong/);
   });

   it('should render a diagnostic with a code and URL', () => {
      const diag: Diagnostic = {
         message: () => 'oops',
         code: () => 'E001',
         url: () => 'https://err.to/E001'
      };

      const result = handler.render(diag);
      expect(result).to_match(/E001/);
      expect(result).to_match(/https:\/\/err\.to\/E001/);
   });

   it('should render cause chains', () => {
      const diag: Diagnostic = {
         message: () => 'outer error',
         diagnostic_source: () => ({
            message: 'inner error',
            cause: null
         } as any)
      };

      const result = handler.render(diag);
      expect(result).to_match(/outer error/);
      expect(result).to_match(/inner error/);
   });

   it('should render labels and snippets', () => {
      const source = new NamedSource('file.ts', 'const x = 10;');
      const labels: LabeledSpan[] = [
         { offset: 6, length: 1, label: 'this variable', primary: true }
      ];

      const diag: Diagnostic = {
         message: () => 'invalid variable',
         source_code: () => source,
         labels: () => labels
      };

      const result = handler.render(diag);
      expect(result).to_match(/file\.ts/);
      expect(result).to_match(/const x = 10/);
      expect(result).to_match(/this variable/);
   });

   it('should merge overlapping labels into a single context', () => {
      const source = new NamedSource('file.ts', 'const abc = 123;');
      const labels: LabeledSpan[] = [
         { offset: 6, length: 1, label: 'label a', primary: false },
         { offset: 7, length: 1, label: 'label b', primary: false }
      ];

      const diag: Diagnostic = {
         message: () => 'collision',
         source_code: () => source,
         labels: () => labels
      };

      const result = handler.render(diag);
      expect(result).to_match(/label a/);
      expect(result).to_match(/label b/);
   });
});