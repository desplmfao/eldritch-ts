'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict-tests/src/command_execution/command_execution_edge_cases.ts
 */

import { describe, it, expect, before_each, mock } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import type { IWorld } from '@eldritch-engine/ecs-core/types/world';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import type { EntityId } from '@eldritch-engine/ecs-core/types/entity';
import type { Query } from '@eldritch-engine/ecs-core/types/markers';
import { get_component_id } from '@eldritch-engine/ecs-core/registries';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { ComponentName } from '@eldritch-engine/plugin-edict/ecs/components/name';
import { CommandNodeType } from '@eldritch-engine/plugin-edict/ecs/components/command_node';
import { ComponentCompiledCommand } from '@eldritch-engine/plugin-edict/ecs/components/runtime/compiled_command';
import { ComponentCommandInvocation } from '@eldritch-engine/plugin-edict/ecs/components/runtime/command_invocation';
import { ComponentPermission } from '@eldritch-engine/plugin-edict/ecs/components/markers/permission';

import { ResourceRawCommandInput } from '@eldritch-engine/plugin-edict/ecs/resources/command_input';

import { PluginEdict } from '@eldritch-engine/plugin-edict/ecs/plugin';

@Reflectable()
export class PermissionAdmin extends ComponentPermission {
}

class SystemHealPlayer extends System {
   override order = 10;

   heal_function = mock((target_player: unknown, amount: unknown) => { });
   ban_function = mock((target_player: unknown) => { });

   async update(
      world: IWorld,
      //
      invocations: Query<[ComponentCommandInvocation]>
   ) {
      for (const [, [invocation]] of invocations) {
         const name_comp = world.component_get(invocation.target_entity_id, ComponentName);

         if (!name_comp) {
            continue;
         }

         if (name_comp.value === 'heal') {
            const [target_player, amount] = invocation.parsed_args!;

            this.heal_function(target_player, amount);
         } else if (name_comp.value === 'ban') {
            const [target_player] = invocation.parsed_args!;

            this.ban_function(target_player);
         }
      }
   }
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('edict - command pipeline edge cases', () => {
      let world: World;
      let command_input: ResourceRawCommandInput;
      let app_system: SystemHealPlayer;
      let heal_command_id: EntityId;
      let ban_command_id: EntityId;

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

         app_system = new SystemHealPlayer();

         await edict_plugin.scheduler.system_add(Schedule.FixedLastUpdate, app_system);

         heal_command_id = await world.entity_spawn_direct({
            components: [
               [
                  ComponentName, {
                     value: 'heal'
                  }
               ],
               [
                  ComponentCompiledCommand, {
                     full_path: ['heal', 'target_player', 'amount'],
                     path_node_types: [CommandNodeType.Literal, CommandNodeType.Argument, CommandNodeType.Argument],
                     full_path_hash: 1n,
                     argument_parser_names: ['string', 'integer'],
                     permission_tag_ids: []
                  }
               ],
            ]
         });

         ban_command_id = await world.entity_spawn_direct({
            components: [
               [
                  ComponentName, {
                     value: 'ban'
                  }
               ],
               [
                  ComponentCompiledCommand, {
                     full_path: ['ban', 'target_player'],
                     path_node_types: [CommandNodeType.Literal, CommandNodeType.Argument],
                     full_path_hash: 2n,
                     argument_parser_names: ['string'],
                     permission_tag_ids: [get_component_id(PermissionAdmin)]
                  }
               ],
            ]
         });

         command_input = world.storage.get(ResourceRawCommandInput)!;

         await world.initialize();
         await world.tick();
      });

      it('should not execute a command if the sender entity is deleted mid-pipeline', async () => {
         const admin_id = await world.entity_spawn_direct({ components: [[PermissionAdmin, {}]] });

         command_input.queue.push({
            raw_string: 'ban evil_user',
            sender_entity_id: admin_id
         });

         await world.entity_delete_direct(admin_id);
         await world.tick();

         expect(app_system.ban_function).not.to_have_been_called('ban execution should be aborted if sender dies');
      });

      it('should not execute a command if its definition is deleted mid-pipeline', async () => {
         const sender_id = await world.entity_create_direct();

         command_input.queue.push({
            raw_string: 'heal notch 100',
            sender_entity_id: sender_id
         });

         await world.entity_delete_direct(heal_command_id);
         await world.tick();

         expect(app_system.heal_function).not.to_have_been_called('heal execution should be aborted if command def dies');
      });

      it('should not execute if sender loses permissions mid-pipeline', async () => {
         const user_id = await world.entity_spawn_direct({ components: [[PermissionAdmin, {}]] });

         command_input.queue.push({
            raw_string: 'ban another_user',
            sender_entity_id: user_id
         });

         await world.component_remove_multiple_direct(user_id, [PermissionAdmin]);
         await world.tick();

         expect(app_system.ban_function).not.to_have_been_called('ban execution aborted due to permission loss');
      });

      it('should correctly process a mixed batch of commands with failures', async () => {
         const admin_id = await world.entity_spawn_direct({ components: [[PermissionAdmin, {}]] });
         const regular_user_id = await world.entity_create_direct();

         command_input.queue.push(
            { raw_string: 'heal notch 100', sender_entity_id: regular_user_id },
            { raw_string: 'ban user1', sender_entity_id: admin_id },
            { raw_string: 'heal jeb bad_value', sender_entity_id: regular_user_id },
            { raw_string: 'ban user2', sender_entity_id: regular_user_id }
         );

         await world.tick();

         expect(app_system.heal_function).to_have_been_called_times(1, 'heal should have been called once for valid command');
         expect(app_system.heal_function).to_have_been_called_with('notch', 100);

         expect(app_system.ban_function).to_have_been_called_times(1, 'ban should have been called once for admin');
         expect(app_system.ban_function).to_have_been_called_with('user1');

         const invocation_view = world.component_view([ComponentCommandInvocation]);

         let invocation_count = 0;

         for await (const _ of invocation_view) {
            invocation_count++;
         }

         expect(invocation_count).to_be(0, 'all invocations should be cleaned up');
      });

      it('should gracefully ignore empty or whitespace-only command strings', async () => {
         const sender_id = await world.entity_create_direct();

         command_input.queue.push(
            { raw_string: '', sender_entity_id: sender_id },
            { raw_string: '   ', sender_entity_id: sender_id }
         );

         await world.tick();

         expect(app_system.heal_function).not.to_have_been_called('no execution for empty string');
         expect(app_system.ban_function).not.to_have_been_called('no execution for whitespace string');
      });
   });
}