'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict-tests/src/command_parsing/types/command_parsing_enum_dynamic.ts
 */

import { describe, it, expect, before_each, mock } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import type { IWorld } from '@eldritch-engine/ecs-core/types/world';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import { Component } from '@eldritch-engine/ecs-core/types/component';
import type { Query } from '@eldritch-engine/ecs-core/types/markers';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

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
import { create_dynamic_enum_parser } from '@eldritch-engine/plugin-edict/ecs/parsers';

@Reflectable()
export class Team extends Component {
}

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

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('edict - dynamic enum argument parsing', () => {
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

         const team_name_parser = create_dynamic_enum_parser({
            getter: (world: IWorld) => {
               const team_entities = world.entity_find_multiple_direct([Team, ComponentName]);
               const names: string[] = [];

               for (const team_id of team_entities) {
                  const name_comp = world.component_get(team_id, ComponentName);

                  if (name_comp) {
                     names.push(name_comp.value);
                  }
               }

               return names;
            },
            error_message_on_not_found: (invalid_value, valid_options) => {
               return `invalid team name '${invalid_value}'. valid teams are: [${valid_options.join(', ')}]`
            }
         });

         parsers.parsers.set('team_name', team_name_parser);

         const team_cmd = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'team' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
            ]
         });

         const join_cmd = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'join' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentParentCommand, { target_entity_id: team_cmd }],
            ]
         });

         await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'team' }],
               [ComponentCommandNode, { type: CommandNodeType.Argument }],
               [ComponentArgType, { type_name: 'team_name' }],
               [ComponentParentCommand, { target_entity_id: join_cmd }],
            ]
         });

         await world.entity_spawn_direct({
            components: [
               [Team, {}],
               [ComponentName, { value: 'Blue' }]
            ]
         });

         await world.entity_spawn_direct({
            components: [
               [Team, {}],
               [ComponentName, { value: 'Red' }]
            ]
         });

         command_input = world.storage.get(ResourceRawCommandInput)!;
         feedback_resource = world.storage.get(ResourceCommandFeedback)!;

         await world.initialize();
         await world.tick();
      });

      it('should parse a valid team name from the world state', async () => {
         const sender_id = await world.entity_create_direct();

         command_input.queue.push({
            raw_string: 'team join Red',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(runner_system.last_invocation).to_have_been_called_times(1, 'invocation count');
         expect(runner_system.last_invocation).to_have_been_called_with(['Red']);
         expect(feedback_resource.queue.length).to_be(0, 'no error feedback');
      });

      it('should fail to parse a team name that does not exist', async () => {
         const sender_id = await world.entity_create_direct();

         command_input.queue.push({
            raw_string: 'team join Green',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(runner_system.last_invocation).not.to_have_been_called('should not execute');
         expect(feedback_resource.queue.length).to_be(1, 'error feedback expected');
         expect(feedback_resource.queue[0]?.message).to_contain("invalid team name 'Green'", 'error message check');
         expect(feedback_resource.queue[0]?.message).to_contain('Blue, Red', 'valid options in error message');
      });

      it('should provide suggestions based on current teams', async () => {
         const suggestions = await get_command_suggestions(world, world.storage.get(ResourceArgumentParserRegistry)!, 'team join ');
         const suggestion_texts = suggestions.map(s => s.text);

         expect(suggestion_texts).to_have_length(2, 'suggestion count');
         expect(suggestion_texts).to_include_all_members(['Blue', 'Red'], 'suggestion content');
      });

      it('should provide filtered suggestions', async () => {
         const suggestions = await get_command_suggestions(world, world.storage.get(ResourceArgumentParserRegistry)!, 'team join R');
         const suggestion_texts = suggestions.map(s => s.text);

         expect(suggestion_texts).to_equal(['Red'], 'filtered suggestion match');
      });

      it('should update valid options for parsing after a new team is added', async () => {
         const sender_id = await world.entity_create_direct();

         await world.entity_spawn_direct({
            components: [
               [Team, {}],
               [ComponentName, { value: 'Green' }]
            ]
         });

         command_input.queue.push({
            raw_string: 'team join Green',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(runner_system.last_invocation).to_have_been_called_times(1, 'invocation count after update');
         expect(runner_system.last_invocation).to_have_been_called_with(['Green']);
      });

      it('should update suggestions after a new team is added', async () => {
         await world.entity_spawn_direct({
            components: [
               [Team, {}],
               [ComponentName, { value: 'Green' }]
            ]
         });

         const suggestions = await get_command_suggestions(world, world.storage.get(ResourceArgumentParserRegistry)!, 'team join ');
         const suggestion_texts = suggestions.map(s => s.text);

         expect(suggestion_texts).to_have_length(3, 'updated suggestion count');
         expect(suggestion_texts).to_include_all_members(['Blue', 'Red', 'Green'], 'updated suggestion content');
      });
   });
}