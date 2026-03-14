'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict-tests/src/compile_commands/compile_commands_advanced_interactions.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import { ComponentName } from '@eldritch-engine/plugin-edict/ecs/components/name';
import { ComponentArgType } from '@eldritch-engine/plugin-edict/ecs/components/arg_type';
import { ComponentCommandNode, CommandNodeType } from '@eldritch-engine/plugin-edict/ecs/components/command_node';
import { ComponentAliasOf } from '@eldritch-engine/plugin-edict/ecs/components/relationship/alias/alias_of';
import { ComponentCompiledCommand } from '@eldritch-engine/plugin-edict/ecs/components/runtime/compiled_command';

import { PluginEdict } from '@eldritch-engine/plugin-edict/ecs/plugin';

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('edict - advanced interaction tests', () => {
      let world: World;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 2
            }
         });

         await world.add_plugins([
            new DefaultPlugins(),
            //
            new PluginEdict()
         ]);

         await world.initialize();
      });

      it('should de-compile a chained alias when its intermediate target is changed', async () => {
         const entity_a = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'a' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
            ]
         });

         const entity_b = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'b' }],
               [ComponentCommandNode, { type: CommandNodeType.Alias }],
               [ComponentAliasOf, { target_path: ['a'] }],
            ]
         });

         const entity_c = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'c' }],
               [ComponentCommandNode, { type: CommandNodeType.Alias }],
               [ComponentAliasOf, { target_path: ['b'] }],
            ]
         });

         await world.tick();

         expect(world.component_has(entity_a, ComponentCompiledCommand)).to_be(true, 'entity_a compiled');
         expect(world.component_has(entity_b, ComponentCompiledCommand)).to_be(true, 'entity_b compiled');
         expect(world.component_has(entity_c, ComponentCompiledCommand)).to_be(true, 'entity_c compiled');
         expect(world.component_get(entity_c, ComponentCompiledCommand)?.full_path).to_equal(['c'], 'entity_c path check');

         await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'd' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
            ]
         });

         await world.component_add_multiple_direct(
            entity_b,
            [
               [ComponentAliasOf, { target_path: ['d'] }]
            ]
         );

         await world.tick();

         const compiled_b = world.component_get(entity_b, ComponentCompiledCommand);
         const compiled_c = world.component_get(entity_c, ComponentCompiledCommand);

         expect(compiled_b).to_be_defined('b re-compiled');
         expect(compiled_c).to_be_defined('c re-compiled (chained)');
      });

      it('should not compile an argument node that is missing ComponentArgType', async () => {
         const entity_gamemode = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'gamemode' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
            ]
         });

         const entity_malformed_arg = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'mode' }],
               [ComponentCommandNode, { type: CommandNodeType.Argument }],
            ]
         });

         await world.tick();

         expect(world.component_has(entity_malformed_arg, ComponentCompiledCommand)).to_be(false, 'should not compile without ArgType');
      });

      it('should compile an argument node once its ComponentArgType is added', async () => {
         const entity_arg = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'player' }],
               [ComponentCommandNode, { type: CommandNodeType.Argument }],
            ]
         });

         await world.tick();

         expect(world.component_has(entity_arg, ComponentCompiledCommand)).to_be(false, 'initially not compiled');

         await world.component_add_multiple_direct(entity_arg, [[ComponentArgType, { type_name: 'player_selector' }]]);

         await world.tick();

         const compiled_arg = world.component_get(entity_arg, ComponentCompiledCommand);
         expect(compiled_arg).to_be_defined('compiled after adding ArgType');
         expect(compiled_arg?.full_path).to_equal(['player'], 'compiled path correct');
         expect(compiled_arg?.argument_parser_names).to_equal(['player_selector'], 'parser name correct');
      });
   });
}