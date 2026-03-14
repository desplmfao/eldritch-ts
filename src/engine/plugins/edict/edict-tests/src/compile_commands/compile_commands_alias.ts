'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict-tests/src/compile_commands/compile_commands_alias.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';
import { get_component_id } from '@eldritch-engine/ecs-core/registries';

import { ComponentName } from '@eldritch-engine/plugin-edict/ecs/components/name';
import { ComponentArgType } from '@eldritch-engine/plugin-edict/ecs/components/arg_type';
import { ComponentCommandNode, CommandNodeType } from '@eldritch-engine/plugin-edict/ecs/components/command_node';
import { ComponentArgumentMap } from '@eldritch-engine/plugin-edict/ecs/components/argument_map';
import { ComponentAliasLiterals } from '@eldritch-engine/plugin-edict/ecs/components/alias_literals';
import { ComponentNumberRange } from '@eldritch-engine/plugin-edict/ecs/components/validation/number_range';
import { ComponentAliasOf } from '@eldritch-engine/plugin-edict/ecs/components/relationship/alias/alias_of';
import { ComponentSubcommands } from '@eldritch-engine/plugin-edict/ecs/components/relationship/subcommand/subcommands';
import { ComponentCompiledCommand } from '@eldritch-engine/plugin-edict/ecs/components/runtime/compiled_command';
import { ComponentResolvedAliasData } from '@eldritch-engine/plugin-edict/ecs/components/runtime/resolved_alias_data';
import { ComponentPermission } from '@eldritch-engine/plugin-edict/ecs/components/markers/permission';

import { PluginEdict } from '@eldritch-engine/plugin-edict/ecs/plugin';

@Reflectable()
export class PermissionAdmin extends ComponentPermission {
}

@Reflectable()
export class PermissionMod extends ComponentPermission {
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('edict - alias compilation', () => {
      let world: World;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 5
            }
         });

         await world.add_plugins([
            new DefaultPlugins(),
            //
            new PluginEdict()
         ]);

         await world.initialize();
      });

      it('should compile a simple alias and inherit properties', async () => {
         // /gamemode <mode>
         // /gamemode creative
         // /gamemode c -> /gamemode creative
         const gamemode_entity = await world.command_spawn_direct({
            components: [
               [ComponentName, { value: 'gamemode' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [PermissionAdmin, {}],
            ],
            children: [
               {
                  components: [
                     [ComponentName, { value: 'mode' }],
                     [ComponentCommandNode, { type: CommandNodeType.Argument }],
                     [ComponentArgType, { type_name: 'gamemode_type' }],
                  ]
               },
               {
                  components: [
                     [ComponentName, { value: 'creative' }],
                     [ComponentCommandNode, { type: CommandNodeType.Literal }],
                  ]
               },
               {
                  components: [
                     [ComponentName, { value: 'c' }],
                     [ComponentCommandNode, { type: CommandNodeType.Alias }],
                     [ComponentAliasOf, { target_path: ['gamemode', 'creative'] }],
                  ]
               }
            ]
         });

         await world.tick();

         const subcommands = world.component_get(gamemode_entity, ComponentSubcommands);
         expect(subcommands).to_be_defined('gamemode subcommands defined');
         const alias_entity = [...subcommands!.source_entities.values()].find((id) => world.component_get(id, ComponentName)?.value === 'c');

         expect(alias_entity).to_be_defined('alias entity found');

         const compiled_alias = world.component_get(alias_entity!, ComponentCompiledCommand);
         expect(compiled_alias).to_be_defined('alias compiled');
         expect(compiled_alias!.full_path).to_equal(['gamemode', 'c'], 'alias full path');
         expect(compiled_alias!.permission_tag_ids).to_contain(get_component_id(PermissionAdmin), 'inherited permission');
         expect(compiled_alias!.argument_parser_names).to_equal([], 'no arguments for simple alias');
      });

      it('should re-compile an alias when its target gets a new permission', async () => {
         const ban_entity = await world.command_spawn_direct({
            components: [
               [ComponentName, { value: 'ban' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
            ],
            children: [
               {
                  components: [
                     [ComponentName, { value: 'player' }],
                     [ComponentCommandNode, { type: CommandNodeType.Argument }],
                     [ComponentArgType, { type_name: 'player' }],
                  ]
               }
            ]
         });

         const b_alias_entity = await world.command_spawn_direct({
            components: [
               [ComponentName, { value: 'b' }],
               [ComponentCommandNode, { type: CommandNodeType.Alias }],
               [ComponentAliasOf, { target_path: ['ban', 'player'] }],
            ],
            children: [{
               components: [
                  [ComponentName, { value: 'user' }],
                  [ComponentCommandNode, { type: CommandNodeType.Argument }],
                  [ComponentArgumentMap, { target_argument_name: 'player' }]
               ]
            }]
         });

         await world.tick();

         let compiled_alias = world.component_get(b_alias_entity, ComponentCompiledCommand);
         expect(compiled_alias).to_be_defined('initial compilation');
         expect(compiled_alias!.permission_tag_ids).to_equal([], 'initially no perms');

         await world.component_add_multiple_direct(ban_entity, [[PermissionAdmin, {}]]);

         await world.tick();

         compiled_alias = world.component_get(b_alias_entity, ComponentCompiledCommand);
         expect(compiled_alias).to_be_defined('re-compiled');
         expect(compiled_alias!.permission_tag_ids).to_contain(get_component_id(PermissionAdmin), 'inherited permission after update');
      });

      it('should delete an alias when its target is deleted', async () => {
         const target_entity = await world.command_spawn_direct({
            components: [
               [ComponentName, { value: 'real' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }]
            ]
         });

         const alias_entity = await world.command_spawn_direct({
            components: [
               [ComponentName, { value: 'alias' }],
               [ComponentCommandNode, { type: CommandNodeType.Alias }],
               [ComponentAliasOf, { target_path: ['real'] }]
            ]
         });

         await world.tick();

         expect(world.entity_is_alive(alias_entity)).to_be(true, 'alias alive');

         await world.entity_delete_direct(target_entity);

         await world.tick();

         expect(world.entity_is_alive(alias_entity)).to_be(false, 'alias deleted after target death');
      });
   });

   describe('edict - advanced aliasing with `command_spawn_direct`', () => {
      let world: World;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 5
            }
         });

         await world.add_plugins([
            new DefaultPlugins(),
            //
            new PluginEdict()
         ]);

         await world.initialize();
      });

      it('should allow a root-level alias to point to a nested command leaf', async () => {
         await world.command_spawn_direct({
            components: [
               [ComponentName, { value: 'gamemode' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [PermissionAdmin, {}],
            ],
            children: [
               {
                  components: [
                     [ComponentName, { value: 'creative' }],
                     [ComponentCommandNode, { type: CommandNodeType.Literal }],
                  ]
               }
            ]
         });

         const root_alias_entity = await world.command_spawn_direct({
            components: [
               [ComponentName, { value: 'creative' }],
               [ComponentCommandNode, { type: CommandNodeType.Alias }],
               [ComponentAliasOf, { target_path: ['gamemode', 'creative'] }],
            ]
         });

         await world.tick();

         const compiled_alias = world.component_get(root_alias_entity, ComponentCompiledCommand);
         expect(compiled_alias).to_be_defined('root alias compiled');
         expect(compiled_alias!.full_path).to_equal(['creative'], 'alias path');
         expect(compiled_alias!.permission_tag_ids).to_contain(get_component_id(PermissionAdmin), 'inherited perms');
      });

      it('should handle an alias pointing to another alias (alias chain)', async () => {
         await world.command_spawn_direct({
            components: [
               [ComponentName, { value: 'gamemode' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [PermissionAdmin, {}]
            ],
            children: [
               {
                  components: [
                     [ComponentName, { value: 'creative' }],
                     [ComponentCommandNode, { type: CommandNodeType.Literal }],
                  ]
               }
            ]
         });

         await world.command_spawn_direct({
            components: [
               [ComponentName, { value: 'gm' }],
               [ComponentCommandNode, { type: CommandNodeType.Alias }],
               [ComponentAliasOf, { target_path: ['gamemode', 'creative'] }]
            ]
         });

         const c_alias_entity = await world.command_spawn_direct({
            components: [
               [ComponentName, { value: 'c' }],
               [ComponentCommandNode, { type: CommandNodeType.Alias }],
               [ComponentAliasOf, { target_path: ['gm'] }]
            ]
         });

         await world.tick();

         const compiled_c = world.component_get(c_alias_entity, ComponentCompiledCommand);
         expect(compiled_c).to_be_defined('chained alias compiled');
         expect(compiled_c?.full_path).to_equal(['c'], 'alias path');
         expect(compiled_c?.permission_tag_ids).to_contain(get_component_id(PermissionAdmin), 'inherited perms via chain');
      });
   });

   describe('edict - alias compilation with argument mapping', () => {
      let world: World;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 5
            }
         });

         await world.add_plugins([
            new DefaultPlugins(),
            //
            new PluginEdict()
         ]);

         await world.initialize();
      });

      it('should compile an alias with argument remapping and renaming', async () => {
         // /particle <effect_name> <position>
         await world.command_spawn_direct({
            components: [
               [ComponentName, { value: 'particle' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [PermissionMod, {}],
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
                           [ComponentName, { value: 'position' }],
                           [ComponentCommandNode, { type: CommandNodeType.Argument }],
                           [ComponentArgType, { type_name: 'vec3' }],
                        ]
                     }
                  ]
               }
            ]
         });

         // /spawn_at <coords> <particle_name>
         const alias_id = await world.command_spawn_direct({
            components: [
               [ComponentName, { value: 'spawn_at' }],
               [ComponentCommandNode, { type: CommandNodeType.Alias }],
               [ComponentAliasOf, { target_path: ['particle', 'effect_name', 'position'] }],
            ],
            children: [
               {
                  components: [
                     [ComponentName, { value: 'coords' }],
                     [ComponentCommandNode, { type: CommandNodeType.Argument }],
                     [ComponentArgumentMap, { target_argument_name: 'position' }],
                  ]
               },
               {
                  components: [
                     [ComponentName, { value: 'particle_name' }],
                     [ComponentCommandNode, { type: CommandNodeType.Argument }],
                     [ComponentArgumentMap, { target_argument_name: 'effect_name' }],
                  ]
               }
            ]
         });

         await world.tick();

         const compiled_alias = world.component_get(alias_id, ComponentCompiledCommand);
         expect(compiled_alias).to_be_defined('alias with mapping compiled');
         expect(compiled_alias!.full_path).to_equal(['spawn_at'], 'alias path');
         expect(compiled_alias!.argument_parser_names).to_equal(['vec3', 'string'], 're-ordered parsers based on map');
         expect(compiled_alias!.permission_tag_ids).to_contain(get_component_id(PermissionMod), 'inherited permission');

         const resolved_data = world.component_get(alias_id, ComponentResolvedAliasData);
         expect(resolved_data).to_be_defined('alias resolution data present');
         expect(resolved_data!.argument_map.get('coords')).to_be('position', 'coords -> position map');
         expect(resolved_data!.argument_map.get('particle_name')).to_be('effect_name', 'particle_name -> effect_name map');
      });

      it('should compile an alias with literal values (preset)', async () => {
         // /particle <effect_name> <position> <scale> <count>
         await world.command_spawn_direct({
            components: [
               [ComponentName, { value: 'particle' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }]
            ],
            children: [
               {
                  components: [
                     [ComponentName, { value: 'effect_name' }],
                     [ComponentCommandNode, { type: CommandNodeType.Argument }],
                     [ComponentArgType, { type_name: 'string' }]
                  ],
                  children: [
                     {
                        components: [
                           [ComponentName, { value: 'position' }],
                           [ComponentCommandNode, { type: CommandNodeType.Argument }],
                           [ComponentArgType, { type_name: 'vec3' }]
                        ],
                        children: [
                           {
                              components: [
                                 [ComponentName, { value: 'scale' }],
                                 [ComponentCommandNode, { type: CommandNodeType.Argument }],
                                 [ComponentArgType, { type_name: 'float' }]
                              ],
                              children: [
                                 {
                                    components: [
                                       [ComponentName, { value: 'count' }],
                                       [ComponentCommandNode, { type: CommandNodeType.Argument }],
                                       [ComponentArgType, { type_name: 'integer' }]
                                    ],
                                 }
                              ]
                           }
                        ]
                     }
                  ]
               }
            ]
         });

         // /big_explosion <at>
         const alias_id = await world.command_spawn_direct({
            components: [
               [ComponentName, { value: 'big_explosion' }],
               [ComponentCommandNode, { type: CommandNodeType.Alias }],
               [ComponentAliasOf, { target_path: ['particle', 'effect_name', 'position', 'scale', 'count'] }],
               [ComponentAliasLiterals, {
                  values: new Map<string, string | number>([
                     ['effect_name', 'explosion_large'],
                     ['scale', 5.0],
                     ['count', 100]
                  ])
               }],
            ],
            children: [
               {
                  components: [
                     [ComponentName, { value: 'at' }],
                     [ComponentCommandNode, { type: CommandNodeType.Argument }],
                     [ComponentArgumentMap, { target_argument_name: 'position' }],
                  ]
               }
            ]
         });

         await world.tick();

         const compiled_alias = world.component_get(alias_id, ComponentCompiledCommand);
         expect(compiled_alias).to_be_defined('literal alias compiled');
         expect(compiled_alias!.full_path).to_equal(['big_explosion'], 'path check');
         expect(compiled_alias!.argument_parser_names).to_equal(['vec3'], 'remaining arg parser');

         const resolved_data = world.component_get(alias_id, ComponentResolvedAliasData);
         expect(resolved_data).to_be_defined('resolution data');
         expect(resolved_data!.literal_values.get('effect_name')).to_be('explosion_large', 'literal effect_name');
         expect(resolved_data!.literal_values.get('scale')).to_be(5.0, 'literal scale');
         expect(resolved_data!.literal_values.get('count')).to_be(100, 'literal count');
         expect(resolved_data!.argument_map.get('at')).to_be('position', 'arg mapping');
      });

      it('should inherit argument types and validation components to its own argument nodes', async () => {
         // /set_level <level_number>
         await world.command_spawn_direct({
            components: [
               [ComponentName, { value: 'set_level' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }]
            ],
            children: [
               {
                  components: [
                     [ComponentName, { value: 'level_number' }],
                     [ComponentCommandNode, { type: CommandNodeType.Argument }],
                     [ComponentArgType, { type_name: 'integer' }],
                     [ComponentNumberRange, { min: 1, max: 10 }],
                  ]
               }
            ]
         });

         // /level <num>
         const alias_id = await world.command_spawn_direct({
            components: [
               [ComponentName, { value: 'level' }],
               [ComponentCommandNode, { type: CommandNodeType.Alias }],
               [ComponentAliasOf, { target_path: ['set_level', 'level_number'] }],
            ],
            children: [{
               components: [
                  [ComponentName, { value: 'num' }],
                  [ComponentCommandNode, { type: CommandNodeType.Argument }],
                  [ComponentArgumentMap, { target_argument_name: 'level_number' }],
               ]
            }]
         });

         await world.tick();
         await world.tick();

         const alias_subcommands = world.component_get(alias_id, ComponentSubcommands);
         expect(alias_subcommands).to_be_defined('alias subcommands');
         const alias_arg_entity_id = [...alias_subcommands!.source_entities.values()][0]!;

         const inherited_arg_type = world.component_get(alias_arg_entity_id, ComponentArgType);
         expect(inherited_arg_type).to_be_defined('arg type inherited');
         expect(inherited_arg_type!.type_name).to_be('integer', 'arg type name match');

         const inherited_range = world.component_get(alias_arg_entity_id, ComponentNumberRange);
         expect(inherited_range).to_be_defined('validation component inherited');
         expect(inherited_range!.min).to_be(1, 'min value match');
         expect(inherited_range!.max).to_be(10, 'max value match');
      });

      it('should correctly chain aliases with literal values and argument mapping', async () => {
         // /gamemode <mode> <player>
         const target_root = await world.command_spawn_direct({
            components: [
               [ComponentName, { value: 'gamemode' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [PermissionAdmin, {}]
            ],
            children: [
               {
                  components: [
                     [ComponentName, { value: 'mode' }],
                     [ComponentCommandNode, { type: CommandNodeType.Argument }],
                     [ComponentArgType, { type_name: 'string' }]
                  ],
                  children: [
                     {
                        components: [
                           [ComponentName, { value: 'player' }],
                           [ComponentCommandNode, { type: CommandNodeType.Argument }],
                           [ComponentArgType, { type_name: 'player' }]
                        ]
                     }
                  ]
               }
            ]
         });

         await world.tick();

         const target_mode_arg = world.component_get(target_root, ComponentSubcommands)!.source_entities.values().next().value;
         const target_player_leaf = world.component_get(target_mode_arg, ComponentSubcommands)!.source_entities.values().next().value;

         // /creative <user> -> /gamemode creative <user>
         await world.command_spawn_direct({
            components: [
               [ComponentName, { value: 'creative' }],
               [ComponentCommandNode, { type: CommandNodeType.Alias }],
               [ComponentAliasOf, { target_path: ['gamemode', 'mode', 'player'] }],
               [ComponentAliasLiterals, { values: new Map([['mode', 'creative']]) }]
            ],
            children: [
               {
                  components: [
                     [ComponentName, { value: 'user' }],
                     [ComponentCommandNode, { type: CommandNodeType.Argument }],
                     [ComponentArgumentMap, { target_argument_name: 'player' }]
                  ]
               }
            ]
         });

         // /c <person> -> /creative <person>
         const alias2_id = await world.command_spawn_direct({
            components: [
               [ComponentName, { value: 'c' }],
               [ComponentCommandNode, { type: CommandNodeType.Alias }],
               [ComponentAliasOf, { target_path: ['creative'] }]
            ],
            children: [
               {
                  components: [
                     [ComponentName, { value: 'person' }],
                     [ComponentCommandNode, { type: CommandNodeType.Argument }],
                     [ComponentArgumentMap, { target_argument_name: 'user' }]
                  ]
               }
            ]
         });

         await world.tick();

         const compiled_alias = world.component_get(alias2_id, ComponentCompiledCommand);
         expect(compiled_alias).to_be_defined('chained complex alias compiled');
         expect(compiled_alias!.full_path).to_equal(['c'], 'path check');
         expect(compiled_alias!.permission_tag_ids).to_contain(get_component_id(PermissionAdmin), 'inherited permission');
         expect(compiled_alias!.argument_parser_names).to_equal(['player'], 'inherited arg parser');

         const resolved_data = world.component_get(alias2_id, ComponentResolvedAliasData);
         expect(resolved_data).to_be_defined('resolution data');
         expect(resolved_data!.target_entity_id).to_be(target_player_leaf, 'final target id match');
         expect(resolved_data!.literal_values.get('mode')).to_be('creative', 'inherited literal value');
         expect(resolved_data!.argument_map.get('person')).to_be('player', 'argument mapping chain resolved');
      });
   });
}