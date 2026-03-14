'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-meitte/tests/report.test.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { Severity } from '@eldritch-engine/type-utils/miette/protocol';

import { Report } from '@self/report';

describe('report collection', () => {
   it('should aggregate multiple diagnostics', () => {
      const report = new Report();

      report.add({ message: () => 'err 1' });
      report.add({ message: () => 'err 2' });

      const output = report.render('narratable');
      expect(output).to_match(/err 1/);
      expect(output).to_match(/err 2/);
   });

   it('should detect if any errors are present', () => {
      const report = new Report();

      report.add({
         message: () => 'just advice',
         severity: () => Severity.Advice
      });

      expect(report.has_errors()).to_be(false);

      report.add({
         message: () => 'real error',
         severity: () => Severity.Error
      });

      expect(report.has_errors()).to_be(true);
   });

   it('should support json array output', () => {
      const report = new Report();

      report.add({ message: () => 'a' });
      report.add({ message: () => 'b' });

      const output = report.render('json');
      const parsed = JSON.parse(output);

      expect(Array.isArray(parsed)).to_be(true);
      expect(parsed.length).to_be(2);
      expect(parsed[0].message).to_be('a');
      expect(parsed[1].message).to_be('b');
   });

   it('should clear diagnostics', () => {
      const report = new Report();

      report.add({ message: () => 'err' });
      report.clear();

      expect(report.render()).to_be('');
   });
});