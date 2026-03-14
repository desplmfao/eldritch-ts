'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/builder/builder-core-tddi/tests/tddi_transform_complex.test.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import * as swc from '@swc/core/index';

import type { IInjectionGenerator, IInjectionGeneratorRegistry, GeneratorCodeTransformation } from '@eldritch-engine/type-utils/tddi/generator';
import type { TDDIMetadata } from '@eldritch-engine/type-utils/tddi/index';

import { TDDIVisitor } from '@self/swc/visitor';
import { SWC_PARSER_OPTIONS } from '@self/utils';

import { apply_code_transformations_fast } from '@eldritch-engine/utils/std/string';

class MockQueryGenerator implements IInjectionGenerator {
   marker_name = 'Query';

   generate_metadata(): TDDIMetadata {
      return {
         injection_type: 'query',
         marker_type_name: 'Query'
      };
   }

   get_required_parameters(): string[] {
      return ['world'];
   }

   get_required_imports(): Set<string> {
      return new Set();
   }

   generate_injection_statement(param_name: string): string {
      return `const ${param_name} = world.query();`;
   }

   process_method_body(
      method_node: swc.ClassMethod,
      param_name: string,
      metadata: TDDIMetadata,
      source_code: string,
      registry: IInjectionGeneratorRegistry,
      ast_start_span: number
   ): GeneratorCodeTransformation[] {
      const transforms: GeneratorCodeTransformation[] = [];

      if (method_node.function.body) {
         for (const stmt of method_node.function.body.stmts) {
            if (
               stmt.type === 'ForOfStatement'
               && stmt.right.type === 'Identifier'
               && stmt.right.value === param_name
            ) {
               let loop_var = 'unknown';

               if (
                  stmt.left.type === 'VariableDeclaration'
                  && stmt.left.declarations[0]?.id.type === 'Identifier'
               ) {
                  loop_var = stmt.left.declarations[0]?.id.value;
               }

               const start = stmt.span.start - ast_start_span;
               const end = stmt.span.end - ast_start_span;

               const body_start = stmt.body.span.start - ast_start_span;
               const body_end = stmt.body.span.end - ast_start_span;
               let body_content = source_code.substring(body_start + 1, body_end - 1);

               // this is horrible but its for the test because its easy, don't do this
               body_content = body_content.replace(/break;/g, 'return false;');
               body_content = body_content.replace(/continue;/g, 'return;');

               const replacement = `${param_name}.each((${loop_var}) => {${body_content}})`;

               transforms.push({
                  start,
                  end,
                  text: replacement
               });
            }
         }
      }

      return transforms;
   }
}

describe('tddi complex transforms', () => {
   let generator: MockQueryGenerator;

   before_each(() => {
      generator = new MockQueryGenerator();
   });

   it('should inject context into methods called locally via this', () => {
      const code = `\
class System {
   helper(q: Query) {
   }

   update(q: Query) {
      this.helper(q);
   }
}`;

      const ast = swc.parseSync(code, SWC_PARSER_OPTIONS);
      const visitor = new TDDIVisitor(code, new Map(), new Set(['Query']), 'test.ts', [generator]);
      visitor.visitModule(ast);

      expect(visitor.z_$file_metadata['System']).to_be_defined('file metadata for class System should exist');
      expect(visitor.z_$file_metadata['System']?.methods['helper']).to_be_undefined('method called via "this" should be ignored in metadata');

      const transformed = apply_code_transformations_fast(code, visitor.transformations);

      expect(transformed).to_contain('helper(world, q: Query)', 'local helper method should accept context');
      expect(transformed).to_contain('update(world)', 'entry method update should be transformed to take world parameter');
      expect(transformed).to_contain('const q = world.query();', 'dependency should be injected at the start of the update method');
      expect(transformed).to_contain('this.helper(world, q);', 'local call should pass context');
   });

   it('should rewrite for-of loops on injected parameters', () => {
      const code = `\
class System {
   update(q: Query) {
      for (const entity of q) {
         if (entity.id > 10) {
            break;
         }

         console.log(entity);

         continue;
      }
   }
}
      `;

      const ast = swc.parseSync(code, SWC_PARSER_OPTIONS);
      const visitor = new TDDIVisitor(code, new Map(), new Set(['Query']), 'test.ts', [generator]);
      visitor.visitModule(ast);

      const transformed = apply_code_transformations_fast(code, visitor.transformations);

      expect(transformed).to_contain('q.each((entity) => {', 'loop should be transformed into callback-based .each call');
      expect(transformed).to_contain('if (entity.id > 10) {', 'inner logic of the loop should be preserved in the callback');
      expect(transformed).to_contain('return false;', 'break statement should be mapped to return false in the callback');
      expect(transformed).to_contain('return;', 'continue statement should be mapped to return in the callback');
      expect(transformed).not.to_contain('for (const entity of q)', 'original for-of loop syntax should be removed');
   });
});