'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict-tests/src/command_execution/system_command.ts
 */

import { describe, it, expect, before_each, mock } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import { entity_id_none, type EntityId } from '@eldritch-engine/ecs-core/types/entity';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import { ComponentName } from '@eldritch-engine/plugin-edict/ecs/components/name';
import { ComponentCommandNode, CommandNodeType } from '@eldritch-engine/plugin-edict/ecs/components/command_node';
import { ComponentParentCommand } from '@eldritch-engine/plugin-edict/ecs/components/relationship/subcommand/parent_command';
import { ComponentCurrentlyExecuted } from '@eldritch-engine/plugin-edict/ecs/components/markers/currently_executed';

import { ResourceSystemCommandRegistry } from '@eldritch-engine/plugin-edict/ecs/resources/system_command_registry';

import { PluginEdict } from '@eldritch-engine/plugin-edict/ecs/plugin';

import { SystemCommand } from '@eldritch-engine/plugin-edict/types/system';

class SystemSayHello extends SystemCommand {
   constructor() {
      super(['say', 'hello']);
   }

   update = mock(async () => { });
}

class SystemWhisper extends SystemCommand {
   constructor() {
      super(['whisper']);
   }

   update = mock(async () => { });
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('edict - SystemCommand dynamic linking and execution', () => {
      let world: World;

      let say_hello_system: SystemSayHello;
      let edict_plugin: PluginEdict;

      let say_entity_id: EntityId;
      let say_hello_entity_id: EntityId;

      async function create_commands() {
         say_entity_id = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'say' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }]
            ],
         });

         say_hello_entity_id = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'hello' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentParentCommand, { target_entity_id: say_entity_id }]
            ],
         });

         await world.tick();
         await world.tick();
      }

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

         say_hello_system = new SystemSayHello();
         await edict_plugin.scheduler.system_add(Schedule.FixedLastUpdate, say_hello_system);

         await create_commands();
      });

      it('should link to the correct command id', async () => {
         await world.initialize();
         await world.tick();

         expect(say_hello_system.target_command_id).not.to_be(entity_id_none, 'target command id should be set after initialization');
         expect(say_hello_system.target_command_id).to_be(say_hello_entity_id, 'target command id should match the spawned hello command entity');
      });

      it('run_criteria should only be true when its specific command is marked for execution', async () => {
         await world.initialize();
         await world.tick();

         await world.component_add_multiple_direct(say_hello_entity_id, [[ComponentCurrentlyExecuted, {}]]);

         await world.tick();
         expect(say_hello_system.update).to_have_been_called_times(1, 'system should update when command is marked executed');

         await world.component_remove_multiple_direct(say_hello_entity_id, [ComponentCurrentlyExecuted]);

         await world.tick();
         expect(say_hello_system.update).to_have_been_called_times(1, 'system should NOT update again after marker is removed');
      });

      it('should unlink from its command when the command entity is deleted', async () => {
         await world.initialize();
         await world.tick();

         expect(say_hello_system.target_command_id).to_be(say_hello_entity_id, 'sanity check: linked before delete');

         await world.entity_delete_direct(say_hello_entity_id);
         await world.tick();
         await world.tick();

         expect(say_hello_system.target_command_id).to_be(entity_id_none, 'target command id should reset to none after deletion');
      });

      it('should re-link to a new command entity with the same path (hot-swap)', async () => {
         await world.initialize();
         await world.tick();

         const original_id = say_hello_entity_id;
         expect(say_hello_system.target_command_id).to_be(original_id, 'sanity check: initially linked');

         await world.entity_delete_direct(say_entity_id);
         await world.tick();
         await world.tick();

         expect(say_hello_system.target_command_id).to_be(entity_id_none, 'unlinked after parent deletion');

         await create_commands();

         await world.tick();

         const new_id = say_hello_entity_id;
         expect(new_id).not.to_be(original_id, 'sanity check: new entity id is different');

         expect(say_hello_system.target_command_id).to_be(new_id, 'system should automatically relink to the new entity');

         await world.component_add_multiple_direct(new_id, [[ComponentCurrentlyExecuted, {}]]);
         await world.tick();
         expect(say_hello_system.update).to_have_been_called_times(1, 'system should execute when new entity is triggered');
      });

      it('should correctly register and unregister from the SystemCommandRegistry', async () => {
         const registry = world.storage.get(ResourceSystemCommandRegistry)!;

         expect(registry.get_systems_for_path(say_hello_system.z_$get_command_path())).to_be_undefined('not registered before init');

         await world.initialize();

         const registered_systems = registry.get_systems_for_path(say_hello_system.z_$get_command_path());
         expect(registered_systems).to_be_defined('registered after init');
         expect(registered_systems?.has(say_hello_system)).to_be(true, 'registry contains the system instance');

         await world.cleanup();
         expect(registry.get_systems_for_path(say_hello_system.z_$get_command_path())).to_be_undefined('unregistered after cleanup');
      });

      it('should handle systems targeting non-existent commands gracefully', async () => {
         const bad_system = new SystemWhisper();
         await edict_plugin.scheduler.system_add(Schedule.RenderUpdate, bad_system);

         await world.initialize();
         await world.tick();

         expect(bad_system.target_command_id).to_be(entity_id_none, 'target id should be none for missing command');

         await world.tick();
         expect(bad_system.update).not.to_have_been_called('system should not run without command target');
      });
   });
}