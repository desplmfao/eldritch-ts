'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/tests/visitors/reflect_metadata_visitor_locations.test.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';
import * as swc from '@swc/core/index';

import { ReflectMetadataVisitor } from '@self/visitors/reflect_metadata_visitor';
import { FileOrigin } from '@eldritch-engine/type-utils/builder/origin';
import { MockBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';

describe('ReflectMetadataVisitor location tracking', () => {
   const registry = new MockBuildTimeRegistry();

   const parse_and_visit = async (source_code: string) => {
      const ast = await swc.parse(source_code, { syntax: 'typescript', decorators: true });

      const visitor = new ReflectMetadataVisitor(
         source_code,
         new Map(),
         'test.ts',
         () => { },
         () => { },
         false,
         FileOrigin.User,
         registry
      );

      visitor.visitModule(ast);

      return visitor.get_collected_metadata();
   };

   it('should correctly identify class boundaries including decorators', async () => {
      const code = `
import { Reflectable } from 'lib';

@Reflectable()
export class TestClass {
}
`.trim();

      const metadata = await parse_and_visit(code);
      const class_meta = metadata.get('TestClass');

      expect(class_meta).to_be_defined('class metadata presence');
      expect(class_meta?.start_line).to_be(3, 'class start line (including decorator)');
      expect(class_meta?.end_line).to_be(5, 'class end line');
   });

   it('should pinpoint the class body braces for injection', async () => {
      const code = `
@Reflectable()
export class BodyTest {
   // content
}
`.trim();

      const metadata = await parse_and_visit(code);
      const class_meta = metadata.get('BodyTest');

      expect(class_meta).to_be_defined('metadata extracted');
      expect(class_meta?.class_body_start.line).to_be(2, 'body opening brace line');
      expect(class_meta?.class_body_end.line).to_be(4, 'body closing brace line');
   });

   it('should verify property ranges include decorators and comments', async () => {
      const code = `
@Reflectable()
class PropTest {
   /** 
    * documentation 
    */
   @ReflectProperty()
   my_prop: u32 = 0;
}
`.trim();

      const metadata = await parse_and_visit(code);
      const class_meta = metadata.get('PropTest');
      const prop = class_meta?.properties.find(p => p.property_key === 'my_prop');

      expect(prop).to_be_defined('property metadata presence');
      expect(prop?.start_line).to_be(3, 'property start line (including doc comment)');
      expect(prop?.end_line).to_be(7, 'property end line');
      expect(prop?.description).to_contain('documentation', 'jsdoc content extraction');
   });

   it('should accurately track method ranges', async () => {
      const code = `
@Reflectable()
class MethodTest {
   method_one() {
      return 1;
   }

   @ReflectProperty()
   method_two() {
      return 2;
   }
}
`.trim();
      const metadata = await parse_and_visit(code);
      const class_meta = metadata.get('MethodTest');

      expect(class_meta?.members.has('method::method_one')).to_be(true, 'method registry check');
      const m1 = class_meta?.members.get('method::method_one')!;
      expect(m1.range.start.line).to_be(3, 'method_one start line');
      expect(m1.range.end.line).to_be(5, 'method_one end line');

      expect(class_meta?.members.has('method::method_two')).to_be(true, 'method registry check with decorator');
      const m2 = class_meta?.members.get('method::method_two')!;
      expect(m2.range.start.line).to_be(7, 'method_two start line (at decorator)');
      expect(m2.range.end.line).to_be(10, 'method_two end line');
   });

   it('should capture exact location of extends and implements clauses', async () => {
      const code = `
@Reflectable()
class ComplexDef extends BaseClass implements IFaceA, IFaceB {
}
`.trim();
      const metadata = await parse_and_visit(code);
      const class_meta = metadata.get('ComplexDef');

      expect(class_meta).to_be_defined('metadata exists');
      expect(class_meta?.extends_clause).to_be_defined('extends clause range check');
      expect(class_meta?.extends_clause?.start.line).to_be(2, 'extends start line');
      expect(class_meta?.extends_clause?.end.line).to_be(2, 'extends end line');
      expect(class_meta?.implements_clause).to_be_defined('implements clause range check');
      expect(class_meta?.implements_clause?.start.line).to_be(2, 'implements start line');
      expect(class_meta?.implements_clause?.end.line).to_be(2, 'implements end line');

      expect(class_meta?.implements_clause?.start.column)
         .to_be_greater_than(class_meta?.extends_clause?.end.column!, 'implements should follow extends in source code');
   });

   it('should handle one-liner classes correctly', async () => {
      const code = `
@Reflectable()
export class Tiny { }
`.trim();

      const metadata = await parse_and_visit(code);
      const class_meta = metadata.get('Tiny');

      expect(class_meta).to_be_defined('metadata exists');
      expect(class_meta?.start_line).to_be(1, 'class start line');
      expect(class_meta?.end_line).to_be(2, 'class end line');
      expect(class_meta?.class_body_start.line).to_be(2, 'opening brace line');
      expect(class_meta?.class_body_start.column).to_be(19, 'opening brace column');
      expect(class_meta?.class_body_end.line).to_be(2, 'closing brace line');
      expect(class_meta?.class_body_end.column).to_be(21, 'closing brace column');
   });
});