'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict-tests/src/command_parsing/types/command_parsing_quoted.ts
 */

import { describe, it, expect, before_each, mock } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { System } from '@eldritch-engine/ecs-core/types/system';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import type { Query } from '@eldritch-engine/ecs-core/types/markers';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import { ComponentName } from '@eldritch-engine/plugin-edict/ecs/components/name';
import { CommandNodeType } from '@eldritch-engine/plugin-edict/ecs/components/command_node';
import { ComponentCompiledCommand } from '@eldritch-engine/plugin-edict/ecs/components/runtime/compiled_command';
import { ComponentCommandInvocation } from '@eldritch-engine/plugin-edict/ecs/components/runtime/command_invocation';

import { ResourceRawCommandInput } from '@eldritch-engine/plugin-edict/ecs/resources/command_input'
import { ResourceCommandFeedback } from '@eldritch-engine/plugin-edict/ecs/resources/command_feedback';

import { PluginEdict } from '@eldritch-engine/plugin-edict/ecs/plugin';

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
   describe('edict - quoted string argument parsing', () => {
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

         await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'say' }],
               [ComponentCompiledCommand, {
                  full_path: ['say'],
                  path_node_types: [CommandNodeType.Literal],
                  full_path_hash: 1n,
                  argument_parser_names: ['string', 'integer'],
                  permission_tag_ids: []
               }],
            ]
         });

         command_input = world.storage.get(ResourceRawCommandInput)!;
         feedback_resource = world.storage.get(ResourceCommandFeedback)!;

         await world.initialize();
         await world.tick();
      });

      it('should parse a multi-word quoted string as a single argument', async () => {
         const sender_id = await world.entity_create_direct();

         command_input.queue.push({
            raw_string: 'say "hello world, this is a test" 1',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(runner_system.last_invocation).to_have_been_called_times(1, 'invocation count');
         expect(runner_system.last_invocation).to_have_been_called_with(['hello world, this is a test', 1]);
         expect(feedback_resource.queue.length).to_be(0, 'no errors expected');
      });

      it('should parse a single-word quoted string', async () => {
         const sender_id = await world.entity_create_direct();

         command_input.queue.push({
            raw_string: 'say "oneword" 2',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(runner_system.last_invocation).to_have_been_called_times(1, 'invocation count');
         expect(runner_system.last_invocation).to_have_been_called_with(['oneword', 2]);
      });

      it('should parse a standard unquoted string as a single word', async () => {
         const sender_id = await world.entity_create_direct();

         command_input.queue.push({
            raw_string: 'say unquoted_word 3',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(runner_system.last_invocation).to_have_been_called_times(1, 'invocation count');
         expect(runner_system.last_invocation).to_have_been_called_with(['unquoted_word', 3]);
      });

      it('should fail parsing if a quote is not terminated', async () => {
         const sender_id = await world.entity_create_direct();

         command_input.queue.push({
            raw_string: 'say "this is an open quote',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(runner_system.last_invocation).not.to_have_been_called('should not execute');
         expect(feedback_resource.queue.length).to_be(1, 'error feedback expected');
         expect(feedback_resource.queue[0]?.message).to_contain('unterminated quote', 'error message check');
      });

      it('should correctly handle arguments appearing after a quoted string', async () => {
         const sender_id = await world.entity_create_direct();

         await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'msg' }],
               [ComponentCompiledCommand, {
                  full_path: ['msg'],
                  path_node_types: [CommandNodeType.Literal],
                  full_path_hash: 2n,
                  argument_parser_names: ['string', 'string'],
                  permission_tag_ids: []
               }],
            ]
         });

         await world.tick();

         command_input.queue.push({
            raw_string: 'msg "quoted part" unquoted_part',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(runner_system.last_invocation).to_have_been_called_times(1, 'invocation count');
         expect(runner_system.last_invocation).to_have_been_called_with(['quoted part', 'unquoted_part']);
      });
   });
}