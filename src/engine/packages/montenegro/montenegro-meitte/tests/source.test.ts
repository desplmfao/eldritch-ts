'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro-meitte/tests/source.test.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import { NamedSource } from '@self/source';

describe('NamedSource', () => {
   const content = 'line one\nline two\nline three\nline four';
   const source = new NamedSource('test.rs', content);

   it('should read a span with no context lines', () => {
      const span = { offset: 9, length: 8 };
      const contents = source.read_span(span, 0, 0);

      expect(contents).to_be_defined();
      expect(contents!.data).to_be('line two\n');
      expect(contents!.line).to_be(1);
      expect(contents!.line_count).to_be(1);
   });

   it('should read a span with context lines before and after', () => {
      const span = { offset: 20, length: 10 };
      const contents = source.read_span(span, 1, 1);

      expect(contents).to_be_defined();
      expect(contents!.data).to_match(/line two/);
      expect(contents!.data).to_match(/line three/);
      expect(contents!.data).to_match(/line four/);
      expect(contents!.line).to_be(1);
      expect(contents!.line_count).to_be(3);
   });

   it('should handle spans at the beginning of the file', () => {
      const span = { offset: 0, length: 8 };
      const contents = source.read_span(span, 1, 0);

      expect(contents!.line).to_be(0);
      expect(contents!.line_count).to_be(1);
   });

   it('should handle spans at the end of the file', () => {
      const span = { offset: content.length - 4, length: 4 };
      const contents = source.read_span(span, 0, 1);

      expect(contents!.line_count).to_be(1);
   });

   it('should return null for out-of-bounds offsets', () => {
      const span = { offset: 999, length: 1 };
      const contents = source.read_span(span, 0, 0);

      expect(contents).to_be_undefined();
   });
});