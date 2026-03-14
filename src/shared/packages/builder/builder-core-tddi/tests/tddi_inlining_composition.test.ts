'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/builder/builder-core-tddi/tests/tddi_inlining_composition.test.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import * as swc from '@swc/core/index';

import type { IInjectionGenerator, IInjectionGeneratorRegistry } from '@eldritch-engine/type-utils/tddi/generator';
import type { ImportInfo, TDDIMetadata } from '@eldritch-engine/type-utils/tddi/index';

import { TDDIVisitor } from '@self/swc/visitor';
import { SWC_PARSER_OPTIONS } from '@self/utils';

import { apply_code_transformations_fast } from '@eldritch-engine/utils/std/string';

interface MockResMetadata extends TDDIMetadata {
   resource: string;
}

interface MockOptionMetadata extends TDDIMetadata {
   inner: TDDIMetadata;
}

class MockResGenerator implements IInjectionGenerator {
   marker_name = 'Res';

   generate_metadata(type_node: swc.TsTypeReference): MockResMetadata {
      return {
         injection_type: 'res',
         marker_type_name: 'Res',
         // @ts-expect-error - i love swc's broken types
         resource: type_node.typeParams!.params[0]!.typeName.value
      };
   }

   get_required_parameters(): string[] {
      return ['world'];
   }

   get_required_imports(meta: MockResMetadata): Set<string> {
      return new Set([meta.resource]);
   }

   generate_expression(meta: MockResMetadata): string {
      return `world.storage.get(${meta.resource})`;
   }
}

class MockOptionGenerator implements IInjectionGenerator {
   marker_name = 'Option';

   generate_metadata(
      type_node: swc.TsTypeReference,
      param_index: number,
      import_map: Map<string, ImportInfo>,
      registry: IInjectionGeneratorRegistry,
      context_file_path: string
   ): MockOptionMetadata {
      const inner_node = type_node.typeParams!.params[0] as swc.TsTypeReference;

      // @ts-expect-error
      const inner_gen = registry.get(inner_node.typeName.value)!;

      return {
         injection_type: 'option',
         marker_type_name: 'Option',
         inner: inner_gen.generate_metadata(inner_node, param_index, import_map, registry, context_file_path)!
      };
   }

   get_required_parameters(): string[] {
      return ['world'];
   }

   get_required_imports(meta: MockOptionMetadata, registry: IInjectionGeneratorRegistry): Set<string> {
      return registry.get(meta.inner.marker_type_name)?.get_required_imports(meta.inner, registry)!;
   }

   generate_expression(meta: MockOptionMetadata, registry: IInjectionGeneratorRegistry): string {
      const inner_gen = registry.get(meta.inner.marker_type_name);
      const inner_expr = inner_gen?.generate_expression?.(meta.inner, registry);

      return `(() => { try { return ${inner_expr}; } catch(e) { return; } })()`;
   }
}

describe('tddi inlining composition', () => {
   let generators: IInjectionGenerator[];

   before_each(() => {
      generators = [new MockResGenerator(), new MockOptionGenerator()];
   });

   it('should generate nested expressions for Option<Res<T>>', async () => {
      const code = `\
class MySystem {
   update(p: Option<Res<MyResource>>) {
      console.log(p);
   }
}`;

      const ast = await swc.parse(code, SWC_PARSER_OPTIONS);
      const visitor = new TDDIVisitor(code, new Map(), new Set(['Res', 'Option']), 'test.ts', generators);
      visitor.visitModule(ast);

      const transformed = apply_code_transformations_fast(code, visitor.transformations);

      expect(transformed).to_contain('update(world)');
      expect(transformed).to_contain('const p = (() => { try { return world.storage.get(MyResource); } catch(e) { return; } })();');
      expect(transformed).to_contain('console.log(p);');
   });
});