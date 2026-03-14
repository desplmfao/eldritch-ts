'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict-tests/src/command_matching.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import type { EntityId } from '@eldritch-engine/ecs-core/types/entity';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import { System } from '@eldritch-engine/ecs-core/types/system';
import type { Query } from '@eldritch-engine/ecs-core/types/markers';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import { CommandNodeType } from '@eldritch-engine/plugin-edict/ecs/components/command_node';
import { ComponentCompiledCommand } from '@eldritch-engine/plugin-edict/ecs/components/runtime/compiled_command';
import { ComponentMatchedCommand } from '@eldritch-engine/plugin-edict/ecs/components/runtime/matched_command';

import { ResourceRawCommandInput } from '@eldritch-engine/plugin-edict/ecs/resources/command_input';

import { PluginEdict } from '@eldritch-engine/plugin-edict/ecs/plugin';

class MatchCollectorSystem extends System {
   override order = -90

   static matches: {
      sender: EntityId,
      target: EntityId,
      args: string[]
   }[] = [];

   async update(
      query: Query<ComponentMatchedCommand>
   ) {
      for (const [id, [matched]] of query) {
         MatchCollectorSystem.matches.push({
            sender: matched.sender_entity_id,
            target: matched.target_entity_id,
            args: [...matched.remaining_args]
         });
      }
   }
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('edict - command matching system', () => {
      let world: World;

      let command_input: ResourceRawCommandInput;

      let sender_id: number;
      let tp_player_entity_id: number;
      let tp_coords_entity_id: number;

      before_each(async () => {
         MatchCollectorSystem.matches = [];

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

         const collector = new MatchCollectorSystem();

         await edict_plugin.scheduler.system_add(Schedule.FixedUpdate, collector);

         command_input = world.storage.get(ResourceRawCommandInput)!;
         sender_id = await world.entity_create_direct();

         tp_player_entity_id = await world.entity_spawn_direct({
            components: [
               [
                  ComponentCompiledCommand,
                  {
                     full_path: ['tp', 'player'],
                     path_node_types: [CommandNodeType.Literal, CommandNodeType.Literal],
                     full_path_hash: 1n,
                     argument_parser_names: [],
                     permission_tag_ids: []
                  }
               ],
            ]
         });

         tp_coords_entity_id = await world.entity_spawn_direct({
            components: [
               [
                  ComponentCompiledCommand,
                  {
                     full_path: ['tp', 'player', 'coords'],
                     path_node_types: [CommandNodeType.Literal, CommandNodeType.Literal, CommandNodeType.Literal],
                     full_path_hash: 2n,
                     argument_parser_names: [],
                     permission_tag_ids: []
                  }
               ],
            ]
         });

         await world.initialize();
         await world.tick();
      });

      it('should match a simple command with no arguments', async () => {
         command_input.queue.push({
            raw_string: 'tp player',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(MatchCollectorSystem.matches.length).to_be(1, 'match count');
         const match = MatchCollectorSystem.matches[0]!;

         expect(match.sender).to_be(sender_id, 'sender match');
         expect(match.target).to_be(tp_player_entity_id, 'command entity match');
         expect(match.args).to_equal([], 'args match');
      });

      it('should match a command with arguments', async () => {
         command_input.queue.push({
            raw_string: 'tp player notch 10 20 30',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(MatchCollectorSystem.matches.length).to_be(1, 'match count');
         const match = MatchCollectorSystem.matches[0]!;

         expect(match.target).to_be(tp_player_entity_id, 'command entity match');
         expect(match.args).to_equal(['notch', '10', '20', '30'], 'captured arguments');
      });

      it('should match the longest valid command path', async () => {
         command_input.queue.push({
            raw_string: 'tp player coords here',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(MatchCollectorSystem.matches.length).to_be(1, 'match count');
         const match = MatchCollectorSystem.matches[0]!;

         expect(match.target).to_be(tp_coords_entity_id, 'deepest match');
         expect(match.args).to_equal(['here'], 'remaining args');
      });

      it('should not create a MatchedCommand for an unknown command', async () => {
         command_input.queue.push({
            raw_string: 'unknown command here',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(MatchCollectorSystem.matches.length).to_be(0, 'no matches expected');
      });

      it('should handle extra whitespace gracefully', async () => {
         command_input.queue.push({
            raw_string: '  tp   player  ',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(MatchCollectorSystem.matches.length).to_be(1, 'match count');
         const match = MatchCollectorSystem.matches[0]!;

         expect(match.target).to_be(tp_player_entity_id, 'command match');
         expect(match.args).to_equal([], 'empty args');
      });
   });
}