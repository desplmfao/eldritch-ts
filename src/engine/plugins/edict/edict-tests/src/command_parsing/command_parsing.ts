'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict-tests/src/command_parsing/command_parsing.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import type { EntityId } from '@eldritch-engine/ecs-core/types/entity';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import type { Query } from '@eldritch-engine/ecs-core/types/markers';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import { CommandNodeType } from '@eldritch-engine/plugin-edict/ecs/components/command_node';
import { ComponentCompiledCommand } from '@eldritch-engine/plugin-edict/ecs/components/runtime/compiled_command';
import { ComponentParsedCommand } from '@eldritch-engine/plugin-edict/ecs/components/runtime/parsed_command';
import { ComponentCommandInvocation } from '@eldritch-engine/plugin-edict/ecs/components/runtime/command_invocation';

import { PluginEdict } from '@eldritch-engine/plugin-edict/ecs/plugin';

class InvocationCollectorSystem extends System {
   static invocations: {
      sender: EntityId,
      target: EntityId,
      args: unknown[]
   }[] = [];

   async update(
      query: Query<ComponentCommandInvocation>
   ) {
      for (const [, [inv]] of query) {
         InvocationCollectorSystem.invocations.push({
            sender: inv.sender_entity_id,
            target: inv.target_entity_id,
            args: [...inv.parsed_args]
         });
      }
   }
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('edict - command argument parsing system', () => {
      let world: World;
      let sender_id: EntityId;
      let command_entity_id: EntityId;

      before_each(async () => {
         InvocationCollectorSystem.invocations = [];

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

         await edict_plugin.scheduler.system_add(Schedule.FixedLastUpdate, new InvocationCollectorSystem());

         sender_id = await world.entity_create_direct();

         command_entity_id = await world.entity_spawn_direct({
            components: [
               [ComponentCompiledCommand, {
                  full_path: ['msg'],
                  path_node_types: [CommandNodeType.Literal],
                  full_path_hash: 1n,
                  argument_parser_names: ['string', 'integer'],
                  permission_tag_ids: []
               }],
            ]
         });

         await world.initialize();
         await world.tick();
      });

      it('should successfully parse valid arguments and create a ParsedCommand', async () => {
         await world.entity_spawn_direct({
            components: [
               [ComponentParsedCommand, {
                  sender_entity_id: sender_id,
                  target_entity_id: command_entity_id,
                  remaining_args: ['hello_world', '123'],
                  parsed_args: [],
               }],
            ]
         });

         await world.tick();

         expect(InvocationCollectorSystem.invocations.length).to_be(1, 'invocation collected');
         const inv = InvocationCollectorSystem.invocations[0]!;

         expect(inv.sender).to_be(sender_id, 'sender match');
         expect(inv.target).to_be(command_entity_id, 'command entity target match');
         expect(inv.args).to_equal(['hello_world', 123], 'parsed args match (string, integer)');
      });

      it('should fail parsing if an argument has an incorrect type', async () => {
         await world.entity_spawn_direct({
            components: [
               [ComponentParsedCommand, {
                  sender_entity_id: sender_id,
                  target_entity_id: command_entity_id,
                  remaining_args: ['a_string', 'not_an_integer'],
                  parsed_args: [],
               }],
            ]
         });

         await world.tick();

         expect(InvocationCollectorSystem.invocations.length).to_be(0, 'invalid type should not result in invocation');
      });

      it('should fail parsing if there are too few arguments', async () => {
         await world.entity_spawn_direct({
            components: [
               [ComponentParsedCommand, {
                  sender_entity_id: sender_id,
                  target_entity_id: command_entity_id,
                  remaining_args: ['only_one_arg'],
                  parsed_args: [],
               }],
            ]
         });

         await world.tick();
         expect(InvocationCollectorSystem.invocations.length).to_be(0, 'too few args should fail');
      });

      it('should fail parsing if there are too many arguments', async () => {
         await world.entity_spawn_direct({
            components: [
               [ComponentParsedCommand, {
                  sender_entity_id: sender_id,
                  target_entity_id: command_entity_id,
                  remaining_args: ['string', '42', 'extra_arg'],
                  parsed_args: [],
               }],
            ]
         });

         await world.tick();
         expect(InvocationCollectorSystem.invocations.length).to_be(0, 'too many args should fail');
      });

      it('should fail parsing if a required parser is not registered', async () => {
         const unregistered_command_id = await world.entity_spawn_direct({
            components: [
               [ComponentCompiledCommand, {
                  full_path: ['special'],
                  path_node_types: [CommandNodeType.Literal],
                  full_path_hash: 2n,
                  argument_parser_names: ['unregistered_parser'],
                  permission_tag_ids: []
               }],
            ]
         });

         await world.tick();

         await world.entity_spawn_direct({
            components: [
               [ComponentParsedCommand, {
                  sender_entity_id: sender_id,
                  target_entity_id: unregistered_command_id,
                  remaining_args: ['some_value'],
                  parsed_args: [],
               }],
            ]
         });

         await world.tick();
         expect(InvocationCollectorSystem.invocations.length).to_be(0, 'missing parser should fail');
      });

      it('should handle multiple MatchedCommand entities in one frame', async () => {
         const command2_id = await world.entity_spawn_direct({
            components: [
               [ComponentCompiledCommand, {
                  full_path: ['float_test'],
                  path_node_types: [CommandNodeType.Literal],
                  full_path_hash: 3n,
                  argument_parser_names: ['float'],
                  permission_tag_ids: []
               }],
            ]
         });

         await world.tick();

         await world.entity_spawn_direct({
            components: [
               [ComponentParsedCommand, {
                  sender_entity_id: sender_id,
                  target_entity_id: command_entity_id,
                  remaining_args: ['valid', '100'],
                  parsed_args: [],
               }],
            ]
         });

         await world.entity_spawn_direct({
            components: [
               [ComponentParsedCommand, {
                  sender_entity_id: sender_id,
                  target_entity_id: command2_id,
                  remaining_args: ['not-a-float'],
                  parsed_args: [],
               }],
            ]
         });

         await world.tick();

         expect(InvocationCollectorSystem.invocations.length).to_be(1, 'only the valid one should succeed');

         const inv = InvocationCollectorSystem.invocations[0]!;
         expect(inv.target).to_be(command_entity_id, 'correct target invoked');
         expect(inv.args).to_equal(['valid', 100], 'correct args passed');
      });
   });
}