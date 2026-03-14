'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict-tests/src/command_parsing/types/command_parsing_enum.ts
 */

import { describe, it, expect, before_each, mock } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { System } from '@eldritch-engine/ecs-core/types/system';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import type { Query } from '@eldritch-engine/ecs-core/types/markers';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import { ComponentName } from '@eldritch-engine/plugin-edict/ecs/components/name';
import { ComponentCommandNode, CommandNodeType } from '@eldritch-engine/plugin-edict/ecs/components/command_node';
import { ComponentParentCommand } from '@eldritch-engine/plugin-edict/ecs/components/relationship/subcommand/parent_command';
import { ComponentArgType } from '@eldritch-engine/plugin-edict/ecs/components/arg_type';
import { ComponentCommandInvocation } from '@eldritch-engine/plugin-edict/ecs/components/runtime/command_invocation';

import { ResourceRawCommandInput } from '@eldritch-engine/plugin-edict/ecs/resources/command_input';
import { ResourceCommandFeedback } from '@eldritch-engine/plugin-edict/ecs/resources/command_feedback';
import { ResourceArgumentParserRegistry } from '@eldritch-engine/plugin-edict/ecs/resources/argument_parser_registry';

import { PluginEdict } from '@eldritch-engine/plugin-edict/ecs/plugin';

import { get_command_suggestions } from '@eldritch-engine/plugin-edict/ecs/suggesters';
import { create_enum_parser } from '@eldritch-engine/plugin-edict/ecs/parsers';

class SystemCommandRunner extends System {
   override order = 10;

   last_invocation = mock((args: unknown) => { });

   async update(
      invocations: Query<ComponentCommandInvocation>
   ) {
      for (const [, [invocation]] of invocations) {
         this.last_invocation(invocation.parsed_args);
      }
   }
}

enum Gamemode {
   Survival,
   Creative,
   Adventure,
   Spectator,
}

enum Difficulty {
   Peaceful,
   Easy,
   Normal,
   Hard,
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('edict - enum argument parsing', () => {
      let world: World;

      let command_input: ResourceRawCommandInput;
      let feedback_resource: ResourceCommandFeedback;
      let runner_system: SystemCommandRunner;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 2
            }
         });

         const edict_plugin = new PluginEdict();

         await world.add_plugins([
            new DefaultPlugins(),
            //
            edict_plugin
         ]);

         runner_system = new SystemCommandRunner();

         await edict_plugin.scheduler.system_add(Schedule.FixedLastUpdate, runner_system);

         const parsers = world.storage.get(ResourceArgumentParserRegistry)!;
         parsers.parsers.set('gamemode', create_enum_parser(Gamemode));
         parsers.parsers.set('difficulty', create_enum_parser(Difficulty));

         const gamemode_cmd = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'gamemode' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
            ]
         });

         await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'mode' }],
               [ComponentCommandNode, { type: CommandNodeType.Argument }],
               [ComponentArgType, { type_name: 'gamemode' }],
               [ComponentParentCommand, { target_entity_id: gamemode_cmd }],
            ]
         });

         const difficulty_cmd = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'difficulty' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
            ]
         });

         await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'level' }],
               [ComponentCommandNode, { type: CommandNodeType.Argument }],
               [ComponentArgType, { type_name: 'difficulty' }],
               [ComponentParentCommand, { target_entity_id: difficulty_cmd }],
            ]
         });

         command_input = world.storage.get(ResourceRawCommandInput)!;
         feedback_resource = world.storage.get(ResourceCommandFeedback)!;

         await world.initialize();
         await world.tick();
      });

      it('should parse a valid numeric enum value (case-insensitive)', async () => {
         const sender_id = await world.entity_create_direct();

         command_input.queue.push({
            raw_string: 'gamemode creative',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(runner_system.last_invocation).to_have_been_called_with(['Creative']);
      });

      it('should fail to parse an invalid numeric enum value', async () => {
         const sender_id = await world.entity_create_direct();

         command_input.queue.push({
            raw_string: 'gamemode invalidmode',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(runner_system.last_invocation).not.to_have_been_called('should not execute invalid command');
         expect(feedback_resource.queue.length).to_be(1, 'error feedback expected');
         expect(feedback_resource.queue[0]?.message).to_contain(`invalid value 'invalidmode'`, 'error message content');
      });

      it('should parse a valid string enum value', async () => {
         const sender_id = await world.entity_create_direct();

         command_input.queue.push({
            raw_string: 'difficulty hard',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(runner_system.last_invocation).to_have_been_called_with(['Hard']);
      });

      it('should provide suggestions for numeric enums', async () => {
         const suggestions = await get_command_suggestions(world, world.storage.get(ResourceArgumentParserRegistry)!, 'gamemode ');
         const suggestion_texts = suggestions.map(s => s.text);
         expect(suggestion_texts).to_include_all_members(['Survival', 'Creative', 'Adventure', 'Spectator'], 'numeric enum suggestions');
      });

      it('should filter suggestions for numeric enums', async () => {
         const suggestions = await get_command_suggestions(world, world.storage.get(ResourceArgumentParserRegistry)!, 'gamemode Cr');
         const suggestion_texts = suggestions.map(s => s.text);
         expect(suggestion_texts).to_equal(['Creative'], 'filtered suggestion match');
      });

      it('should provide suggestions for string enums (case-insensitive)', async () => {
         const suggestions = await get_command_suggestions(world, world.storage.get(ResourceArgumentParserRegistry)!, 'difficulty n');
         const suggestion_texts = suggestions.map(s => s.text);
         expect(suggestion_texts).to_equal(['Normal'], 'filtered string enum suggestion');
      });
   });
}