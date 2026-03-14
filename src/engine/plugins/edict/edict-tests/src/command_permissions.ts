'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict-tests/src/command_permissions.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import type { EntityId } from '@eldritch-engine/ecs-core/types/entity';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import type { Query } from '@eldritch-engine/ecs-core/types/markers';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import { get_component_id } from '@eldritch-engine/ecs-core/registries';

import { CommandNodeType } from '@eldritch-engine/plugin-edict/ecs/components/command_node';
import { ComponentCompiledCommand } from '@eldritch-engine/plugin-edict/ecs/components/runtime/compiled_command';
import { ComponentMatchedCommand } from '@eldritch-engine/plugin-edict/ecs/components/runtime/matched_command';
import { ComponentCommandInvocation } from '@eldritch-engine/plugin-edict/ecs/components/runtime/command_invocation';
import { ComponentPermission } from '@eldritch-engine/plugin-edict/ecs/components/markers/permission';

import { PluginEdict } from '@eldritch-engine/plugin-edict/ecs/plugin';

@Reflectable()
export class PermissionAdmin extends ComponentPermission {
}

@Reflectable()
export class PermissionModerator extends ComponentPermission {
}

class InvocationCollectorSystem extends System {
   static invocations: { sender: EntityId, target: EntityId }[] = [];

   async update(query: Query<[ComponentCommandInvocation]>) {
      for (const [id, [inv]] of query) {
         InvocationCollectorSystem.invocations.push({
            sender: inv.sender_entity_id,
            target: inv.target_entity_id
         });
      }
   }
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('edict - command permission checking system', () => {
      let world: World;
      let sender_no_perms: EntityId;
      let sender_mod: EntityId;
      let sender_admin: EntityId;

      let cmd_public: EntityId;
      let cmd_mod: EntityId;
      let cmd_admin: EntityId;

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

         sender_no_perms = await world.entity_create_direct();
         sender_mod = await world.entity_spawn_direct({ components: [[PermissionModerator, {}]] });
         sender_admin = await world.entity_spawn_direct({ components: [[PermissionAdmin, {}]] });

         cmd_public = await world.entity_spawn_direct({
            components: [
               [ComponentCompiledCommand, {
                  full_path: ['public'],
                  path_node_types: [CommandNodeType.Literal],
                  full_path_hash: 1n,
                  argument_parser_names: [],
                  permission_tag_ids: []
               }],
            ]
         });

         cmd_mod = await world.entity_spawn_direct({
            components: [
               [ComponentCompiledCommand, {
                  full_path: ['mod'],
                  path_node_types: [CommandNodeType.Literal],
                  full_path_hash: 2n,
                  argument_parser_names: [],
                  permission_tag_ids: [get_component_id(PermissionModerator)]
               }],
            ]
         });

         cmd_admin = await world.entity_spawn_direct({
            components: [
               [ComponentCompiledCommand, {
                  full_path: ['admin'],
                  path_node_types: [CommandNodeType.Literal],
                  full_path_hash: 3n,
                  argument_parser_names: [],
                  permission_tag_ids: [get_component_id(PermissionAdmin)]
               }],
            ]
         });

         await world.initialize();
         await world.tick();
      });

      it('should allow execution for a public command from any sender', async () => {
         await world.entity_spawn_direct({
            components: [
               [ComponentMatchedCommand, {
                  sender_entity_id: sender_no_perms,
                  target_entity_id: cmd_public,
                  remaining_args: [],
               }],
            ]
         });

         await world.tick();

         expect(InvocationCollectorSystem.invocations.length).to_be(1, 'invocation count');
         expect(InvocationCollectorSystem.invocations[0]!.target).to_be(cmd_public, 'correct target invoked');
      });

      it('should allow execution when sender has the required permission', async () => {
         await world.entity_spawn_direct({
            components: [
               [ComponentMatchedCommand, {
                  sender_entity_id: sender_mod,
                  target_entity_id: cmd_mod,
                  remaining_args: [],
               }],
            ]
         });

         await world.tick();

         expect(InvocationCollectorSystem.invocations.length).to_be(1, 'invocation count');
         expect(InvocationCollectorSystem.invocations[0]!.target).to_be(cmd_mod, 'correct target invoked');
      });

      it('should deny execution when sender lacks the required permission', async () => {
         await world.entity_spawn_direct({
            components: [
               [ComponentMatchedCommand, {
                  sender_entity_id: sender_no_perms,
                  target_entity_id: cmd_admin,
                  remaining_args: [],
               }],
            ]
         });

         await world.tick();

         expect(InvocationCollectorSystem.invocations.length).to_be(0, 'should be denied');
      });

      it('should deny execution when sender has some, but not all, required permissions', async () => {
         const cmd_super = await world.entity_spawn_direct({
            components: [
               [ComponentCompiledCommand, {
                  full_path: ['super'],
                  path_node_types: [CommandNodeType.Literal],
                  full_path_hash: 4n,
                  argument_parser_names: [],
                  permission_tag_ids: [
                     get_component_id(PermissionAdmin),
                     get_component_id(PermissionModerator)
                  ]
               }],
            ]
         });

         await world.tick();

         await world.entity_spawn_direct({
            components: [
               [ComponentMatchedCommand, {
                  sender_entity_id: sender_admin,
                  target_entity_id: cmd_super,
                  remaining_args: [],
               }],
            ]
         });

         await world.tick();

         expect(InvocationCollectorSystem.invocations.length).to_be(0, 'should be denied (missing mod perm)');
      });

      it('should allow execution if a sender has more permissions than required', async () => {
         const sender_super = await world.entity_spawn_direct({
            components: [
               [PermissionAdmin, {}],
               [PermissionModerator, {}]
            ]
         });

         await world.entity_spawn_direct({
            components: [
               [ComponentMatchedCommand, {
                  sender_entity_id: sender_super,
                  target_entity_id: cmd_mod,
                  remaining_args: [],
               }],
            ]
         });

         await world.tick();

         expect(InvocationCollectorSystem.invocations.length).to_be(1, 'invocation allowed');
      });
   });
}