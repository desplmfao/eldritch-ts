'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict-tests/src/command_suggestions/command_suggestions_async.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import { ComponentName } from '@eldritch-engine/plugin-edict/ecs/components/name';
import { ComponentArgType } from '@eldritch-engine/plugin-edict/ecs/components/arg_type';
import { ComponentCommandNode, CommandNodeType } from '@eldritch-engine/plugin-edict/ecs/components/command_node';
import { ComponentParentCommand } from '@eldritch-engine/plugin-edict/ecs/components/relationship/subcommand/parent_command';

import { ResourceArgumentParserRegistry, type ArgumentParser } from '@eldritch-engine/plugin-edict/ecs/resources/argument_parser_registry';

import { PluginEdict } from '@eldritch-engine/plugin-edict/ecs/plugin';

import { get_command_suggestions } from '@eldritch-engine/plugin-edict/ecs/suggesters';

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('edict - asynchronous command suggestions', () => {
      let world: World;

      let parsers: ResourceArgumentParserRegistry;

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

         parsers = world.storage.get(ResourceArgumentParserRegistry)!;

         const faction_member_parser: ArgumentParser = {
            parse: (_, input) => ({
               success: true,
               value: input[0],
               consumed_words: 1
            }),
            get_suggestions: async (_, partial_input) => {
               const members: string[] = [];

               if (partial_input.startsWith('a')) {
                  members.push('alice', 'anna');
               } else if (partial_input.startsWith('b')) {
                  members.push('bob');
               } else {
                  members.push('alice', 'anna', 'bob', 'charlie');
               }

               return members
                  .filter(name => name.startsWith(partial_input))
                  .map(name => ({ text: name, tooltip: 'Faction member' }));
            },
         };

         parsers.parsers.set('faction_member', faction_member_parser);

         const faction_cmd = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'faction' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
            ]
         });

         const kick_cmd = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'kick' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentParentCommand, { target_entity_id: faction_cmd }],
            ]
         });

         await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'member' }],
               [ComponentCommandNode, { type: CommandNodeType.Argument }],
               [ComponentArgType, { type_name: 'faction_member' }],
               [ComponentParentCommand, { target_entity_id: kick_cmd }],
            ]
         });

         await world.initialize();

         await world.tick();
      });

      async function getSuggestionTexts(input: string): Promise<string[]> {
         const suggestions = await get_command_suggestions(world, parsers, input);

         return suggestions.map(s => s.text);
      }

      it('should return suggestions from an async provider', async () => {
         const suggestions = await getSuggestionTexts('faction kick ');

         expect(suggestions).to_include_all_members(['alice', 'anna', 'bob', 'charlie'], 'async suggestions match');
         expect(suggestions.length).to_be(4, 'async suggestions count');
      });

      it('should filter suggestions from an async provider based on partial input', async () => {
         const suggestions = await getSuggestionTexts('faction kick a');

         expect(suggestions).to_include_all_members(['alice', 'anna'], 'filtered async suggestions match');
         expect(suggestions.length).to_be(2, 'filtered async suggestions count');
      });

      it('should return an empty array if async suggestions do not match', async () => {
         const suggestions = await getSuggestionTexts('faction kick z');

         expect(suggestions).to_equal([], 'no suggestions for invalid input');
      });

      it('should correctly handle multiple async suggestions in a chain if needed', async () => {
         const suggestions = await getSuggestionTexts('faction kick b');

         expect(suggestions).to_equal(['bob'], 'single async match');
      });
   });
}