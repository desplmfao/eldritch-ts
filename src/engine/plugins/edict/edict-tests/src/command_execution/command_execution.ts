'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict-tests/src/command_execution/command_execution.ts
 */

import { describe, it, expect, before_each, mock } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import type { IWorld } from '@eldritch-engine/ecs-core/types/world';
import { System } from '@eldritch-engine/ecs-core/types/system';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import type { Query } from '@eldritch-engine/ecs-core/types/markers';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import { get_component_id } from '@eldritch-engine/ecs-core/registries';

import { ComponentName } from '@eldritch-engine/plugin-edict/ecs/components/name';
import { CommandNodeType } from '@eldritch-engine/plugin-edict/ecs/components/command_node';
import { ComponentCompiledCommand } from '@eldritch-engine/plugin-edict/ecs/components/runtime/compiled_command';
import { ComponentCommandInvocation } from '@eldritch-engine/plugin-edict/ecs/components/runtime/command_invocation';
import { ComponentCurrentlyExecuted } from '@eldritch-engine/plugin-edict/ecs/components/markers/currently_executed';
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
            const [target_player, amount] = invocation.parsed_args;

            this.heal_function(target_player, amount);
         } else if (name_comp.value === 'ban') {
            const [target_player] = invocation.parsed_args;

            this.ban_function(target_player);
         }
      }
   }
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('edict - end-to-end command execution', () => {
      let world: World;
      let command_input: ResourceRawCommandInput;
      let app_system: SystemHealPlayer;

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

         await world.entity_spawn_direct({
            components: [
               [
                  ComponentName,
                  {
                     value: 'heal'
                  }
               ],
               [
                  ComponentCompiledCommand,
                  {
                     full_path: ['heal', 'target_player', 'amount'],
                     path_node_types: [CommandNodeType.Literal, CommandNodeType.Argument, CommandNodeType.Argument],
                     full_path_hash: 1n,
                     argument_parser_names: ['string', 'integer'],
                     permission_tag_ids: []
                  }
               ],
            ]
         });

         await world.entity_spawn_direct({
            components: [
               [
                  ComponentName,
                  {
                     value: 'ban'
                  }
               ],
               [
                  ComponentCompiledCommand,
                  {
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

      it('should execute a valid command from start to finish', async () => {
         const sender_id = await world.entity_create_direct();

         command_input.queue.push({
            raw_string: 'heal notch 100',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(app_system.heal_function).to_have_been_called_times(1, 'heal command executed once');
         expect(app_system.heal_function).to_have_been_called_with('notch', 100);
         expect(app_system.ban_function).not.to_have_been_called('ban command should NOT have run');

         app_system.heal_function.mock_clear();

         command_input.queue.push({
            raw_string: 'heal notch 100',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(app_system.heal_function).to_have_been_called_times(1, 'heal command executed again');
         expect(app_system.heal_function).to_have_been_called_with('notch', 100);
         expect(app_system.ban_function).not.to_have_been_called('ban command still not run');

         const invocation_view = world.component_view([ComponentCommandInvocation]);
         let invocation_count = 0;

         for await (const _ of invocation_view) {
            invocation_count++;
         }

         expect(invocation_count).to_be(0, 'invocation entities cleaned up');

         const marker_view = world.component_view([ComponentCurrentlyExecuted]);
         let marker_count = 0;

         for await (const _ of marker_view) {
            marker_count++;
         }

         expect(marker_count).to_be(0, 'execution markers cleaned up');
      });

      it('should not execute a command that fails parsing', async () => {
         const sender_id = await world.entity_create_direct();

         command_input.queue.push({
            raw_string: 'heal notch invalid_amount',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(app_system.heal_function).not.to_have_been_called('system should ignore failed parse');
      });

      it('should not execute a command if permissions are insufficient', async () => {
         const sender_id = await world.entity_create_direct();

         command_input.queue.push({
            raw_string: 'ban evil_user',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(app_system.ban_function).not.to_have_been_called('system should ignore unauthorized call');
      });

      it('should execute a command if permissions are sufficient', async () => {
         const admin_sender_id = await world.entity_spawn_direct({ components: [[PermissionAdmin, {}]] });

         command_input.queue.push({
            raw_string: 'ban evil_user',
            sender_entity_id: admin_sender_id
         });


         await world.tick();

         expect(app_system.ban_function).to_have_been_called_times(1, 'admin authorized call executed');
         expect(app_system.ban_function).to_have_been_called_with('evil_user');
      });
   });
}