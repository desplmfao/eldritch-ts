'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-meitte/tests/json.test.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { Severity, type Diagnostic } from '@eldritch-engine/type-utils/miette/protocol';

import { JSONReportHandler } from '@self/handler/json';

describe('JSONReportHandler', () => {
   const handler = new JSONReportHandler();

   it('should serialize a simple diagnostic to json', () => {
      const diag: Diagnostic = {
         message: () => 'error message',
         code: () => 'CODE_1',
         severity: () => Severity.Error
      };

      const result = handler.render(diag);
      const parsed = JSON.parse(result);

      expect(parsed.message).to_be('error message');
      expect(parsed.code).to_be('CODE_1');
      expect(parsed.severity).to_be('error');
   });

   it('should include cause chains in json output', () => {
      const diag: Diagnostic = {
         message: () => 'top',
         diagnostic_source: () => new Error('bottom')
      };

      const result = handler.render(diag);
      const parsed = JSON.parse(result);

      expect(parsed.causes).to_contain('bottom');
   });

   it('should recursively serialize related diagnostics', () => {
      const diag: Diagnostic = {
         message: () => 'main',
         related: () => [
            { message: () => 'related 1' }
         ]
      };

      const result = handler.render(diag);
      const parsed = JSON.parse(result);

      expect(parsed.related.length).to_be(1);
      expect(parsed.related[0].message).to_be('related 1');
   });
});