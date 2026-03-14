'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/tests/codegen/guerrero_codegen_predefined.test.ts
 */

import { describe, it, expect } from '@eldritch-engine/test/index';

import * as swc from '@swc/core/index';

import { MockBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';
import { FileOrigin } from '@eldritch-engine/type-utils/builder/origin';

import { ReflectMetadataVisitor } from '@self/visitors/reflect_metadata_visitor';
import { SchemaLayoutCalculator } from '@self/layout/calculator';
import { generate_schema_layout_code } from '@self/utils/schema';
import { TypeResolver } from '@self/layout/resolver';

import { MockCodegenStrategy } from '@self/codegen/mock';

describe('guerrero codegen for predefined schemas with z_$schema_props', () => {
   const mock_strategy = new MockCodegenStrategy();

   it('should generate a schema, augmenting z_$schema_props with jsdoc', async () => {
      const mock_source_code = `\
@Reflectable()
export class MockVec3 {
   static readonly z_$schema: SchemaLayout = GUERRERO_SCHEMA_PLACEHOLDER;

   static readonly z_$schema_props: MetadataProperty[] = [
      {
         property_key: 'x',
         order: 0,
         type: 'f32',
         description: 'x-component'
      },
      {
         property_key: 'y',
         order: 1,
         type: 'f32'
      },
      {
         property_key: 'z',
         order: 2,
         type: 'f32'
      },
   ];
}\
`;

      const registry = new MockBuildTimeRegistry();
      registry.resolver = new TypeResolver(registry, mock_strategy);
      mock_strategy.registry = registry;
      mock_strategy.resolver = registry.resolver;

      const ast = await swc.parse(mock_source_code, { syntax: 'typescript', decorators: true });
      const visitor = new ReflectMetadataVisitor(mock_source_code, new Map(), 'test.ts', () => { }, () => { }, false, FileOrigin.User, registry);
      visitor.visitModule(ast);
      const metadata_map = visitor.get_collected_metadata();
      const mock_metadata = metadata_map.get('MockVec3');

      expect(mock_metadata).to_be_defined('metadata collection');
      expect(mock_metadata!.properties.length).to_be(3, 'property count in metadata');
      expect(mock_metadata!.properties.find(p => p.property_key === 'x')?.description).to_be('x-component', 'description extraction');

      registry.metadata.set('test.ts', new Map([['MockVec3', mock_metadata!]]));
      const calculator = new SchemaLayoutCalculator(registry, registry.resolver);
      const layout = calculator.calculate_schema_layout('MockVec3', mock_metadata!);

      registry.add_layout('MockVec3', layout);

      expect(layout).to_be_defined('layout calculation');
      expect(layout.total_size).to_be(12, 'total size of predefined vec3');
      expect(layout.alignment).to_be(4, 'alignment of predefined vec3');

      const generated_code = generate_schema_layout_code(mock_strategy, layout);

      const debug_block_regex = /\s*\/\/\/ #if RUNTIME_GUERRERO_DEBUG_SCHEMA\n([\s\S]*?)\n\s*\/\/\/ #endif/;
      const matches = generated_code.match(new RegExp(debug_block_regex, 'g'));

      expect(matches).not.to_be_undefined('debug blocks should be generated');
      expect(matches!.length).to_be(4, 'should have 4 debug blocks (1 class-level + 3 properties)');

      expect(generated_code).to_match(/class_ctor.*MockVec3/, 'class constructor reference');

      expect(generated_code).to_match(/\/\/\/ #if RUNTIME_GUERRERO_DEBUG_SCHEMA\n\s*property_key: 'x'/, 'property debug info start');
      expect(generated_code).to_contain(`description: 'x-component'`, 'description in debug info');
      expect(generated_code).to_contain(`type: 'f32'`, 'type string in debug info');
      expect(generated_code).to_contain(`/// #endif`, 'debug info block closure');

      expect(generated_code).to_match(/offset: 0,\n\s*size: 4,/, 'binary layout offset match');
      expect(generated_code).to_match(/offset: 4,\n\s*size: 4,/, 'binary layout offset match');
      expect(generated_code).to_match(/offset: 8,\n\s*size: 4,/, 'binary layout offset match');
   });

   it('should extract descriptions from jsdoc for reflected properties', async () => {
      const mock_source_code = `\
import type { u32, str, bool, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class PlayerInfo {
   /**
    * the player's unique identifier
    *
    * stored as a u32
    */
   id!: t<u32>;

   /**
    * the player's display name
    *
    * this can be changed by the player
    */
   @ReflectProperty({ description: 'explicit description overrides jsdoc' })
   name!: t<str>;
   
   /** a simple flag */
   @ReflectProperty()
   active!: t<bool>;
}\
`;

      const registry = new MockBuildTimeRegistry();
      registry.resolver = new TypeResolver(registry, mock_strategy);
      mock_strategy.registry = registry;
      mock_strategy.resolver = registry.resolver;

      const ast = await swc.parse(mock_source_code, { syntax: 'typescript', decorators: true });
      const visitor = new ReflectMetadataVisitor(mock_source_code, new Map(), 'test.ts', () => { }, () => { }, false, FileOrigin.User, registry);
      visitor.visitModule(ast);

      const metadata_map = visitor.get_collected_metadata();
      const mock_metadata = metadata_map.get('PlayerInfo');
      expect(mock_metadata).to_be_defined('metadata found');

      registry.metadata.set('test.ts', new Map([['PlayerInfo', mock_metadata!]]));
      const calculator = new SchemaLayoutCalculator(registry, registry.resolver);
      const layout = calculator.calculate_schema_layout('PlayerInfo', mock_metadata!);

      registry.add_layout('PlayerInfo', layout);

      const id_prop = layout.properties.find(p => p.property_key === 'id')!;
      const name_prop = layout.properties.find(p => p.property_key === 'name')!;
      const active_prop = layout.properties.find(p => p.property_key === 'active')!;

      expect(id_prop.description).to_be(`the player's unique identifier\n\nstored as a u32`, 'jsdoc extraction');
      expect(name_prop.description).to_be('explicit description overrides jsdoc', 'decorator description override check');
      expect(active_prop.description).to_be('a simple flag', 'one-liner jsdoc extraction');

      const generated_code = generate_schema_layout_code(mock_strategy, layout);
      expect(generated_code).to_contain(`description: 'the player\\'s unique identifier\\n\\nstored as a u32'`, 'generated description string escaping');
      expect(generated_code).to_contain(`description: 'explicit description overrides jsdoc'`, 'generated description code check');
      expect(generated_code).to_contain(`description: 'a simple flag'`, 'generated description code check');
   });

   it('should correctly parse an enum and collect its metadata', async () => {
      const mock_source_code = `\
export const enum MyEnum {
   A,
   B = 5,
   C
}

@Reflectable()
export class EnumComponent {
   state!: MyEnum;
}\
`;

      const registry = new MockBuildTimeRegistry();
      registry.resolver = new TypeResolver(registry, mock_strategy);
      mock_strategy.registry = registry;
      mock_strategy.resolver = registry.resolver;

      const ast = await swc.parse(mock_source_code, { syntax: 'typescript', tsx: false, decorators: true });
      const visitor = new ReflectMetadataVisitor(mock_source_code, new Map(), 'test.ts', () => { }, () => { }, false, FileOrigin.User, registry);
      visitor.visitModule(ast);

      const metadata_map = visitor.get_collected_metadata();
      expect(metadata_map.has('MyEnum')).to_be(true, 'enum in metadata map');

      const enum_meta = metadata_map.get('MyEnum')!;
      expect(enum_meta.definition_type).to_be('enum', 'type check');
      expect(enum_meta.is_reflectable).to_be(false, 'enum should not be marked as reflectable (classes only)');
      expect(enum_meta.enum_members).to_equal([
         { name: 'A', value: 0 },
         { name: 'B', value: 5 },
         { name: 'C', value: 6 },
      ], 'enum value calculation');

      const component_meta = metadata_map.get('EnumComponent');
      expect(component_meta).to_be_defined('class metadata present');
      expect(component_meta!.properties.find(p => p.property_key === 'state')?.type).to_be('MyEnum', 'property type match');
   });

   it('should extract bit_width from @ReflectProperty decorator', async () => {
      const mock_source_code = `\
import type { u8, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class BitfieldComponent {
   @ReflectProperty({ bits: 4 })
   nibble!: t<u8>;
}\
`;

      const registry = new MockBuildTimeRegistry();
      registry.resolver = new TypeResolver(registry, mock_strategy);
      mock_strategy.registry = registry;
      mock_strategy.resolver = registry.resolver;

      const ast = await swc.parse(mock_source_code, { syntax: 'typescript', decorators: true });
      const visitor = new ReflectMetadataVisitor(mock_source_code, new Map(), 'test.ts', () => { }, () => { }, false, FileOrigin.User, registry);
      visitor.visitModule(ast);

      const metadata_map = visitor.get_collected_metadata();
      const mock_metadata = metadata_map.get('BitfieldComponent');
      expect(mock_metadata).to_be_defined('metadata present');

      const nibble_prop = mock_metadata!.properties.find(p => p.property_key === 'nibble')!;
      expect(nibble_prop).to_be_defined('property metadata found');
      expect(nibble_prop.bits).to_be(4, 'bits metadata extraction');
   });

   it('should extract default_value from @ReflectProperty decorator', async () => {
      const mock_source_code = `\
import type { str, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class DefaultValueComponent {
   @ReflectProperty({ default_value: 'Hello, World!' })
   data!: t<str>;
}\
`;

      const registry = new MockBuildTimeRegistry();
      registry.resolver = new TypeResolver(registry, mock_strategy);
      mock_strategy.registry = registry;
      mock_strategy.resolver = registry.resolver;

      const ast = await swc.parse(mock_source_code, { syntax: 'typescript', decorators: true });
      const visitor = new ReflectMetadataVisitor(mock_source_code, new Map(), 'test.ts', () => { }, () => { }, false, FileOrigin.User, registry);
      visitor.visitModule(ast);

      const metadata_map = visitor.get_collected_metadata();
      const mock_metadata = metadata_map.get('DefaultValueComponent');
      expect(mock_metadata).to_be_defined('metadata present');

      const prop = mock_metadata!.properties.find(p => p.property_key === 'data')!;
      expect(prop.default_value).to_equal('Hello, World!', 'default value literal extraction');
   });

   it('should throw an error for a non-literal default_value', async () => {
      const mock_source_code = `\
import type { u64, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class InvalidDefaultComponent {
   @ReflectProperty({ default_value: new Date() })
   timestamp!: t<u64>;
}\
`;

      const registry = new MockBuildTimeRegistry();
      registry.resolver = new TypeResolver(registry, mock_strategy);
      mock_strategy.registry = registry;
      mock_strategy.resolver = registry.resolver;

      const ast = await swc.parse(mock_source_code, { syntax: 'typescript', decorators: true });
      const visitor = new ReflectMetadataVisitor(mock_source_code, new Map(), 'test.ts', () => { }, () => { }, false, FileOrigin.User, registry);

      expect(() => visitor.visitModule(ast)).to_throw(/unsupported expression type 'NewExpression' in default value/, 'should reject complex expressions in default values');
   });

   it('should extract a default_value object for a nested guerrero struct property', async () => {
      const mock_source_code = `\
import { Reflectable, ReflectProperty } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { f32, t } from '@eldritch-engine/type-utils/guerrero/markers';

@Reflectable()
export class Vec2 {
   x!: t<f32>;
   y!: t<f32>;
}

@Reflectable()
export class GameObject {
   @ReflectProperty({ default_value: { x: 100, y: 200 } })
   position!: t<Vec2>;
}\
`;

      const registry = new MockBuildTimeRegistry();
      registry.resolver = new TypeResolver(registry, mock_strategy);
      mock_strategy.registry = registry;
      mock_strategy.resolver = registry.resolver;

      const ast = await swc.parse(mock_source_code, { syntax: 'typescript', decorators: true });
      const visitor = new ReflectMetadataVisitor(mock_source_code, new Map(), 'test.ts', () => { }, () => { }, false, FileOrigin.User, registry);
      visitor.visitModule(ast);

      const metadata_map = visitor.get_collected_metadata();
      const mock_metadata = metadata_map.get('GameObject');
      expect(mock_metadata).to_be_defined('metadata present');

      const prop = mock_metadata!.properties.find(p => p.property_key === 'position')!;
      expect(prop.default_value).to_equal({ x: 100, y: 200 }, 'nested object default value extraction');
   });

   it('should extract default_value from property initializers without a decorator', async () => {
      const mock_source_code = `\
import { Reflectable, ReflectProperty } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { f32, u32, str, t } from '@eldritch-engine/type-utils/guerrero/markers';

export const enum MyEnum { A, B = 5, C };
const DEFAULT_HEALTH = 100;

@Reflectable()
export class Vec2 {
   x!: t<f32>;
   y!: t<f32>;
}

@Reflectable()
export class InitializerComponent {
   health: t<u32> = DEFAULT_HEALTH;
   player_name: t<str> = 'default_player';
   start_position: t<Vec2> = { x: 10, y: 20 }; // WILL type error, but is functional
   state: MyEnum = MyEnum.B;
}\
`;

      const registry = new MockBuildTimeRegistry();
      registry.resolver = new TypeResolver(registry, mock_strategy);
      mock_strategy.registry = registry;
      mock_strategy.resolver = registry.resolver;

      const ast = await swc.parse(mock_source_code, { syntax: 'typescript', decorators: true });
      const visitor = new ReflectMetadataVisitor(mock_source_code, new Map(), 'test.ts', () => { }, () => { }, false, FileOrigin.User, registry);
      visitor.visitModule(ast);

      const metadata_map = visitor.get_collected_metadata();

      const enum_meta = metadata_map.get('MyEnum');
      expect(enum_meta).to_be_defined('enum metadata found');

      const mock_metadata = metadata_map.get('InitializerComponent');
      expect(mock_metadata).to_be_defined('class metadata found');

      const health_prop = mock_metadata!.properties.find(p => p.property_key === 'health')!;
      const name_prop = mock_metadata!.properties.find(p => p.property_key === 'player_name')!;
      const pos_prop = mock_metadata!.properties.find(p => p.property_key === 'start_position')!;
      const state_prop = mock_metadata!.properties.find(p => p.property_key === 'state')!;

      expect(health_prop.default_value).to_equal(100, 'constant initializer extraction');
      expect(name_prop.default_value).to_be('default_player', 'string literal initializer extraction');
      expect(pos_prop.default_value).to_equal({ x: 10, y: 20 }, 'object literal initializer extraction');
      expect(state_prop.default_value).to_be(5, 'enum member initializer extraction');
   });
});