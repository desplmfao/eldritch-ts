'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict-tests/src/command_spawn_defer.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';
import type { EntityId } from '@eldritch-engine/ecs-core/types/entity';

import { PluginEdict } from '@eldritch-engine/plugin-edict/ecs/plugin';

import { ComponentName } from '@eldritch-engine/plugin-edict/ecs/components/name';
import { ComponentCommandNode, CommandNodeType } from '@eldritch-engine/plugin-edict/ecs/components/command_node';
import { ComponentArgType } from '@eldritch-engine/plugin-edict/ecs/components/arg_type';
import { ComponentParentCommand } from '@eldritch-engine/plugin-edict/ecs/components/relationship/subcommand/parent_command';
import { ComponentSubcommands } from '@eldritch-engine/plugin-edict/ecs/components/relationship/subcommand/subcommands';
import { ComponentCompiledCommand } from '@eldritch-engine/plugin-edict/ecs/components/runtime/compiled_command';

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('edict - recursive command_spawn_defer', () => {
      let world: World;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 2
            }
         });

         await world.add_plugins([
            new DefaultPlugins(),
            //
            new PluginEdict()
         ]);

         await world.initialize();
      });

      it('should correctly build a multi-level command hierarchy from a single definition', async () => {
         world.command_spawn_defer({
            components: [
               [ComponentName, { value: 'particle' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
            ],
            children: [
               {
                  components: [
                     [ComponentName, { value: 'effect' }],
                     [ComponentCommandNode, { type: CommandNodeType.Literal }],
                  ],
                  children: [
                     {
                        components: [
                           [ComponentName, { value: 'effect_name' }],
                           [ComponentCommandNode, { type: CommandNodeType.Argument }],
                           [ComponentArgType, { type_name: 'string' }],
                        ],
                        children: [
                           {
                              components: [
                                 [ComponentName, { value: 'target_player' }],
                                 [ComponentCommandNode, { type: CommandNodeType.Argument }],
                                 [ComponentArgType, { type_name: 'player' }],
                              ],
                           },
                        ],
                     },
                  ],
               },
               {
                  components: [
                     [ComponentName, { value: 'speed' }],
                     [ComponentCommandNode, { type: CommandNodeType.Literal }],
                  ],
               },
            ],
         });

         await world.tick();
         await world.tick();

         const particle_entity = world.entity_find_direct([ComponentName])!;
         const particle_name = world.component_get(particle_entity!, ComponentName);
         expect(particle_name?.value).to_be('particle', 'root name check');
         expect(world.component_has(particle_entity!, ComponentParentCommand)).to_be(false, 'root has no parent');
         expect(world.component_has(particle_entity!, ComponentCompiledCommand)).to_be(false, 'root not compiled (not leaf)');

         const particle_subcommands = world.component_get(particle_entity!, ComponentSubcommands);
         expect(particle_subcommands?.source_entities.size).to_be(2, 'root subcommands count');

         let effect_entity: EntityId | undefined;
         let speed_entity: EntityId | undefined;

         for (const child_id of particle_subcommands!.source_entities.values()) {
            const name_comp = world.component_get(child_id, ComponentName);

            if (name_comp?.value === 'effect') {
               effect_entity = child_id;
            }

            if (name_comp?.value === 'speed') {
               speed_entity = child_id;
            }
         }

         expect(effect_entity).to_be_defined('effect child found');
         expect(speed_entity).to_be_defined('speed child found');

         const speed_parent = world.component_get(speed_entity!, ComponentParentCommand);
         expect(speed_parent?.target_entity_id).to_be(particle_entity, 'speed parent check');
         const speed_compiled = world.component_get(speed_entity!, ComponentCompiledCommand);
         expect(speed_compiled).to_be_defined('speed compiled');
         expect(speed_compiled?.full_path).to_equal(['particle', 'speed'], 'speed path');

         const effect_parent = world.component_get(effect_entity!, ComponentParentCommand);
         expect(effect_parent?.target_entity_id).to_be(particle_entity, 'effect parent check');
         expect(world.component_has(effect_entity!, ComponentCompiledCommand)).to_be(false, 'effect not compiled (not leaf)');

         const effect_subcommands = world.component_get(effect_entity!, ComponentSubcommands);
         expect(effect_subcommands?.source_entities.size).to_be(1, 'effect subcommands count');
         const effect_name_entity = effect_subcommands!.source_entities.values().next().value;
         const effect_name_name = world.component_get(effect_name_entity, ComponentName);
         expect(effect_name_name?.value).to_be('effect_name', 'effect_name arg found');

         const effect_name_subcommands = world.component_get(effect_name_entity!, ComponentSubcommands);
         const target_player_entity = effect_name_subcommands!.source_entities.values().next().value;
         const target_player_name = world.component_get(target_player_entity, ComponentName);
         expect(target_player_name?.value).to_be('target_player', 'target_player arg found');

         const target_player_compiled = world.component_get(target_player_entity, ComponentCompiledCommand);
         expect(target_player_compiled).to_be_defined('target_player compiled');
         expect(target_player_compiled?.full_path).to_equal(['particle', 'effect', 'effect_name', 'target_player'], 'deep path check');
         expect(target_player_compiled?.argument_parser_names).to_equal(['string', 'player'], 'arg parser types');
      });
   });
}