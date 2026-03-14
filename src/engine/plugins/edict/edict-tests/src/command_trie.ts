'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict-tests/src/command_trie.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { entity_id_none } from '@eldritch-engine/ecs-core/types/entity';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import { CommandNodeType } from '@eldritch-engine/plugin-edict/ecs/components/command_node';
import { ComponentCompiledCommand } from '@eldritch-engine/plugin-edict/ecs/components/runtime/compiled_command';

import { ResourceCommandTrie } from '@eldritch-engine/plugin-edict/ecs/resources/command_trie';

import { PluginEdict } from '@eldritch-engine/plugin-edict/ecs/plugin';

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('edict - command Trie building', () => {
      let world: World;

      let trie_resource: ResourceCommandTrie;
      let edict_plugin: PluginEdict;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 2
            }
         });

         edict_plugin = new PluginEdict();

         await world.add_plugins([
            new DefaultPlugins(),
            //
            edict_plugin
         ]);

         trie_resource = world.storage.get(ResourceCommandTrie)!;

         await world.initialize();
      });

      it('should build a simple Trie from multiple commands', async () => {
         const cmd1 = await world.entity_spawn_direct({
            components: [
               [
                  ComponentCompiledCommand,
                  {
                     full_path: ['gamemode', 'creative'],
                     path_node_types: [CommandNodeType.Literal, CommandNodeType.Literal],
                     full_path_hash: 1n,
                     argument_parser_names: [],
                     permission_tag_ids: []
                  }
               ],
            ]
         });

         const cmd2 = await world.entity_spawn_direct({
            components: [
               [
                  ComponentCompiledCommand,
                  {
                     full_path: ['gamemode', 'survival'],
                     path_node_types: [CommandNodeType.Literal, CommandNodeType.Literal],
                     full_path_hash: 2n,
                     argument_parser_names: [],
                     permission_tag_ids: []
                  }
               ],
            ]
         });

         const cmd3 = await world.entity_spawn_direct({
            components: [
               [
                  ComponentCompiledCommand,
                  {
                     full_path: ['ban'],
                     path_node_types: [CommandNodeType.Literal],
                     full_path_hash: 3n,
                     argument_parser_names: [],
                     permission_tag_ids: []
                  }
               ],
            ]
         });

         await world.tick();

         const root = trie_resource.root;
         expect(root.children.has('gamemode')).to_be(true, 'gamemode root node exists');
         expect(root.children.has('ban')).to_be(true, 'ban root node exists');
         expect(root.children.has('teleport')).to_be(false, 'unrelated command does not exist');

         const gamemode_node = root.children.get('gamemode')!;
         expect(gamemode_node.entity_id).to_be(entity_id_none, 'gamemode node is not a leaf');
         expect(gamemode_node.children.has('creative')).to_be(true, 'creative child exists');
         expect(gamemode_node.children.has('survival')).to_be(true, 'survival child exists');

         const creative_node = gamemode_node.children.get('creative')!;
         expect(creative_node.entity_id).to_be(cmd1, 'creative node maps to cmd1 entity');

         const ban_node = root.children.get('ban')!;
         expect(ban_node.entity_id).to_be(cmd3, 'ban node maps to cmd3 entity');
      });

      it('should rebuild the Trie when a command is added', async () => {
         const kick_id = await world.entity_spawn_direct({
            components: [
               [
                  ComponentCompiledCommand,
                  {
                     full_path: ['kick'],
                     path_node_types: [CommandNodeType.Literal],
                     full_path_hash: 1n,
                     argument_parser_names: [],
                     permission_tag_ids: []
                  }
               ],
            ]
         });

         await world.tick();

         expect(trie_resource.root.children.has('kick')).to_be(true, 'kick added');
         expect(trie_resource.root.children.get('kick')?.entity_id).to_be(kick_id, 'kick entity id match');
      });

      it('should rebuild the Trie when a command is removed', async () => {
         const ban_entity = await world.entity_spawn_direct({
            components: [
               [
                  ComponentCompiledCommand,
                  {
                     full_path: ['ban'],
                     path_node_types: [CommandNodeType.Literal],
                     full_path_hash: 1n,
                     argument_parser_names: [],
                     permission_tag_ids: []
                  }
               ],
            ]
         });

         await world.tick();

         expect(trie_resource.root.children.has('ban')).to_be(true, 'ban initially exists');

         await world.entity_delete_direct(ban_entity);

         await world.tick();

         expect(trie_resource.root.children.has('ban')).to_be(false, 'ban removed from trie');
      });

      it('should handle an empty set of commands', async () => {
         await world.tick();

         expect(trie_resource.root.children.size).to_be(0, 'empty trie children');
         expect(trie_resource.root.entity_id).to_be(entity_id_none, 'empty root id');
      });
   });
}