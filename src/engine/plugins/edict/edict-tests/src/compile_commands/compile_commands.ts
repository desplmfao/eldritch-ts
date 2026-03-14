'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict-tests/src/compile_commands/compile_commands.ts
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
import { ComponentParentCommand } from '@eldritch-engine/plugin-edict/ecs/components/relationship/subcommand/parent_command';
import { ComponentCompiledCommand } from '@eldritch-engine/plugin-edict/ecs/components/runtime/compiled_command';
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
   describe('edict - initial compilation', () => {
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

      it('should correctly compile a simple leaf command upon creation', async () => {
         const heal_entity = await world.entity_spawn_direct({
            components: [
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentName, { value: 'heal' }],
               [PermissionMod, {}],
            ]
         });

         await world.tick();

         const compiled_comp = world.component_get(heal_entity, ComponentCompiledCommand);
         expect(compiled_comp).to_be_defined('heal compiled');
         expect(compiled_comp!.full_path).to_equal(['heal'], 'path check');
         expect(compiled_comp!.argument_parser_names).to_equal([], 'no arguments');
         expect(compiled_comp!.permission_tag_ids).to_contain(get_component_id(PermissionMod), 'permissions check');
      });

      it('should correctly compile a command with arguments and inherited permissions', async () => {
         const tp_entity = await world.entity_spawn_direct({
            components: [
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentName, { value: 'tp' }],
               [PermissionAdmin, {}],
            ]
         });

         const target_arg_entity = await world.entity_spawn_direct({
            components: [
               [ComponentCommandNode, { type: CommandNodeType.Argument }],
               [ComponentName, { value: 'target' }],
               [ComponentArgType, { type_name: 'player' }],
               [ComponentParentCommand, { target_entity_id: tp_entity }],
               [PermissionMod, {}],
            ]
         });

         const dest_arg_entity = await world.entity_spawn_direct({
            components: [
               [ComponentCommandNode, { type: CommandNodeType.Argument }],
               [ComponentName, { value: 'destination' }],
               [ComponentArgType, { type_name: 'vec3' }],
               [ComponentParentCommand, { target_entity_id: target_arg_entity }],
            ]
         });

         await world.tick();

         const compiled_comp = world.component_get(dest_arg_entity, ComponentCompiledCommand);
         expect(compiled_comp).to_be_defined('dest arg compiled');
         expect(compiled_comp!.full_path).to_equal(['tp', 'target', 'destination'], 'path check');
         expect(compiled_comp!.argument_parser_names).to_equal(['player', 'vec3'], 'arg types');
         expect(compiled_comp!.permission_tag_ids).to_contain(get_component_id(PermissionAdmin), 'root perm');
         expect(compiled_comp!.permission_tag_ids).to_contain(get_component_id(PermissionMod), 'node perm');
         expect(compiled_comp!.permission_tag_ids.length).to_be(2, 'total perms');
      });

      it('should not compile a node that is not a leaf node (has subcommands)', async () => {
         const parent_entity = await world.entity_spawn_direct({
            components: [
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentName, { value: 'parent' }],
            ]
         });

         await world.entity_spawn_direct({
            components: [
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentName, { value: 'child' }],
               [ComponentParentCommand, { target_entity_id: parent_entity }],
            ]
         });

         await world.tick();

         expect(world.component_has(parent_entity, ComponentCompiledCommand)).to_be(false, 'parent not compiled');
      });

      it('should compile leaf nodes at different depths', async () => {
         const gamemode_entity = await world.entity_spawn_direct({
            components: [
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentName, { value: 'gamemode' }],
            ]
         });

         const creative_entity = await world.entity_spawn_direct({
            components: [
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentName, { value: 'creative' }],
               [ComponentParentCommand, { target_entity_id: gamemode_entity }],
            ]
         });

         await world.tick();

         const compiled_gm = world.component_get(gamemode_entity, ComponentCompiledCommand);
         expect(compiled_gm).to_be_undefined('gm not compiled');

         const compiled_creative = world.component_get(creative_entity, ComponentCompiledCommand);
         expect(compiled_creative).to_be_defined('creative compiled');
         expect(compiled_creative!.full_path).to_equal(['gamemode', 'creative'], 'creative path');
      });

      it('should compile a node when it becomes a leaf after its child is removed', async () => {
         const parent_entity = await world.entity_spawn_direct({
            components: [
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentName, { value: 'parent' }],
            ]
         });

         const child_entity = await world.entity_spawn_direct({
            components: [
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentName, { value: 'child' }],
               [ComponentParentCommand, { target_entity_id: parent_entity }],
            ]
         });

         await world.tick();

         expect(world.component_has(parent_entity, ComponentCompiledCommand)).to_be(false, 'parent initially not compiled');

         await world.entity_delete_direct(child_entity);

         await world.tick();

         const compiled_comp = world.component_get(parent_entity, ComponentCompiledCommand);
         expect(compiled_comp).to_be_defined('parent compiled after child deletion');
         expect(compiled_comp!.full_path).to_equal(['parent'], 'parent path');
      });
   });


   describe('edict - runtime graph modifications', () => {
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

      it('should compile a new root command added at runtime', async () => {
         const kick_entity = await world.entity_spawn_direct({
            components: [
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentName, { value: 'kick' }],
               [PermissionAdmin, {}],
            ]
         });

         await world.tick();

         const compiled_kick = world.component_get(kick_entity, ComponentCompiledCommand);
         expect(compiled_kick).to_be_defined('runtime kick compiled');
         expect(compiled_kick!.full_path).to_equal(['kick'], 'path check');
      });

      it('should de-compile a parent when a child is added at runtime', async () => {
         const heal_entity = await world.entity_spawn_direct({
            components: [
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentName, { value: 'heal' }],
            ]
         });

         await world.tick();

         expect(world.component_has(heal_entity, ComponentCompiledCommand)).to_be(true, 'heal initially compiled');

         await world.entity_spawn_direct({
            components: [
               [ComponentCommandNode, { type: CommandNodeType.Argument }],
               [ComponentName, { value: 'target' }],
               [ComponentParentCommand, { target_entity_id: heal_entity }],
            ]
         });

         await world.tick();

         expect(world.component_has(heal_entity, ComponentCompiledCommand)).to_be(false, 'heal de-compiled after child added');
      });

      it('should re-compile a parent when its last child is removed at runtime', async () => {
         const parent_entity = await world.entity_spawn_direct({
            components: [
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentName, { value: 'parent' }],
            ]
         });

         const child_entity = await world.entity_spawn_direct({
            components: [
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentName, { value: 'child' }],
               [ComponentParentCommand, { target_entity_id: parent_entity }],
            ]
         });

         await world.tick();

         expect(world.component_has(parent_entity, ComponentCompiledCommand)).to_be(false, 'parent initially not compiled');

         await world.entity_delete_direct(child_entity);

         await world.tick();

         const compiled_comp = world.component_get(parent_entity, ComponentCompiledCommand);
         expect(compiled_comp).to_be_defined('parent compiled');
         expect(compiled_comp!.full_path).to_equal(['parent'], 'path check');
      });

      it('should handle reparenting correctly at runtime', async () => {
         const team_entity = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'team' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }]
            ]
         });

         const add_entity = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'add' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentParentCommand, { target_entity_id: team_entity }]
            ]
         });

         const player_entity = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'player' }],
               [ComponentCommandNode, { type: CommandNodeType.Argument }],
               [ComponentArgType, { type_name: 'player' }],
               [ComponentParentCommand, { target_entity_id: add_entity }]
            ]
         });

         await world.tick();

         expect(world.component_has(team_entity, ComponentCompiledCommand)).to_be(false, 'team not compiled');
         expect(world.component_has(add_entity, ComponentCompiledCommand)).to_be(false, 'add not compiled');
         expect(world.component_get(player_entity, ComponentCompiledCommand)?.full_path).to_equal(['team', 'add', 'player'], 'player initial path');

         await world.component_remove_multiple_direct(add_entity, [ComponentParentCommand]);

         await world.tick();

         expect(world.component_get(team_entity, ComponentCompiledCommand)?.full_path).to_equal(['team'], 'team compiled as leaf');
         expect(world.entity_is_alive(add_entity)).to_be(false, 'add deleted (orphaned)');
         expect(world.entity_is_alive(player_entity)).to_be(false, 'player deleted (recursive orphan)');
      });
   });

   describe('edict - advanced recompilation scenarios', () => {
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

      it('should re-compile descendant leaves when a parent node name changes', async () => {
         const gamemode_entity = await world.entity_spawn_direct({
            components: [
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentName, { value: 'gamemode' }],
            ]
         });

         const creative_entity = await world.entity_spawn_direct({
            components: [
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentName, { value: 'creative' }],
               [ComponentParentCommand, { target_entity_id: gamemode_entity }],
            ]
         });

         await world.tick();

         let compiled_creative = world.component_get(creative_entity, ComponentCompiledCommand);
         expect(compiled_creative?.full_path).to_equal(['gamemode', 'creative'], 'initial path');

         await world.component_add_multiple_direct(gamemode_entity, [[ComponentName, { value: 'gm' }]]);

         await world.tick();

         compiled_creative = world.component_get(creative_entity, ComponentCompiledCommand);
         expect(compiled_creative).to_be_defined('re-compiled');
         expect(compiled_creative?.full_path).to_equal(['gm', 'creative'], 'updated path');
      });

      it('should re-compile descendant leaves when a permission is added to a parent', async () => {
         const settings_entity = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'settings' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
            ]
         });

         const audio_entity = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'audio' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentParentCommand, { target_entity_id: settings_entity }],
            ]
         });

         const volume_entity = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'volume' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentParentCommand, { target_entity_id: audio_entity }],
               [PermissionMod, {}],
            ]
         });

         await world.tick();

         let compiled_volume = world.component_get(volume_entity, ComponentCompiledCommand);
         expect(compiled_volume?.permission_tag_ids).to_equal([get_component_id(PermissionMod)], 'initial perms');

         await world.component_add_multiple_direct(settings_entity, [[PermissionAdmin, {}]]);

         await world.tick();

         compiled_volume = world.component_get(volume_entity, ComponentCompiledCommand);
         expect(compiled_volume).to_be_defined('re-compiled');
         expect(compiled_volume?.permission_tag_ids).to_contain(get_component_id(PermissionAdmin), 'new perm inherited');
         expect(compiled_volume?.permission_tag_ids).to_contain(get_component_id(PermissionMod), 'old perm retained');
         expect(compiled_volume?.permission_tag_ids.length).to_be(2, 'total perms');
      });

      it('should re-compile descendant leaves when a permission is removed from a parent', async () => {
         const settings_entity = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'settings' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [PermissionAdmin, {}],
            ]
         });

         const volume_entity = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'volume' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentParentCommand, { target_entity_id: settings_entity }],
            ]
         });

         await world.tick();

         let compiled_volume = world.component_get(volume_entity, ComponentCompiledCommand);
         expect(compiled_volume?.permission_tag_ids).to_equal([get_component_id(PermissionAdmin)], 'initial perms');

         await world.component_remove_multiple_direct(settings_entity, [PermissionAdmin]);

         await world.tick();

         compiled_volume = world.component_get(volume_entity, ComponentCompiledCommand);
         expect(compiled_volume).to_be_defined('re-compiled');
         expect(compiled_volume?.permission_tag_ids).to_equal([], 'perms cleared');
      });

      it('should re-compile descendant leaves when an argument type changes', async () => {
         const particle_entity = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'particle' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
            ]
         });

         const type_arg_entity = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'type' }],
               [ComponentCommandNode, { type: CommandNodeType.Argument }],
               [ComponentArgType, { type_name: 'string' }],
               [ComponentParentCommand, { target_entity_id: particle_entity }],
            ]
         });

         await world.tick();

         let compiled_type_arg = world.component_get(type_arg_entity, ComponentCompiledCommand);
         expect(compiled_type_arg?.argument_parser_names).to_equal(['string'], 'initial arg type');

         await world.component_add_multiple_direct(type_arg_entity, [[ComponentArgType, { type_name: 'particle_effect' }]]);

         await world.tick();

         compiled_type_arg = world.component_get(type_arg_entity, ComponentCompiledCommand);
         expect(compiled_type_arg).to_be_defined('re-compiled');
         expect(compiled_type_arg?.argument_parser_names).to_equal(['particle_effect'], 'updated arg type');
      });

      it('should delete orphaned children and re-compile the new leaf when an intermediate node is deleted', async () => {
         const entity_a = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'a' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }]
            ]
         });

         const entity_b = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'b' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentParentCommand, { target_entity_id: entity_a }]
            ]
         });

         const entity_c = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'c' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentParentCommand, { target_entity_id: entity_b }]
            ]
         });

         await world.tick();

         expect(world.component_has(entity_a, ComponentCompiledCommand)).to_be(false, 'a not leaf');
         expect(world.component_has(entity_b, ComponentCompiledCommand)).to_be(false, 'b not leaf');
         expect(world.component_has(entity_c, ComponentCompiledCommand)).to_be(true, 'c is leaf');
         expect(world.entity_is_alive(entity_c)).to_be(true, 'c is alive');

         await world.entity_delete_direct(entity_b);

         await world.tick();

         expect(world.entity_is_alive(entity_b)).to_be(false, 'b deleted');
         expect(world.entity_is_alive(entity_c)).to_be(false, 'c deleted (orphaned)');
         expect(world.component_has(entity_a, ComponentCompiledCommand)).to_be(true, 'a now leaf');

         const compiled_a = world.component_get(entity_a, ComponentCompiledCommand);
         expect(compiled_a?.full_path).to_equal(['a'], 'a path');
      });

      it('should re-compile a whole sub-tree when it is re-parented', async () => {
         const root1 = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'root1' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }]
            ]
         });

         const root2 = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'root2' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }]
            ]
         });

         const subtree_parent = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'sub' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentParentCommand, { target_entity_id: root1 }]
            ]
         });

         const subtree_leaf = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'leaf' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentParentCommand, { target_entity_id: subtree_parent }]
            ]
         });

         await world.tick();

         let compiled_leaf = world.component_get(subtree_leaf, ComponentCompiledCommand);
         expect(compiled_leaf?.full_path).to_equal(['root1', 'sub', 'leaf'], 'initial path');
         expect(world.component_has(root1, ComponentCompiledCommand)).to_be(false, 'root1 not leaf');
         expect(world.component_has(root2, ComponentCompiledCommand)).to_be(true, 'root2 is leaf');

         await world.component_add_multiple_direct(
            subtree_parent,
            [
               [ComponentParentCommand, { target_entity_id: root2 }]
            ]
         );

         await world.tick();

         compiled_leaf = world.component_get(subtree_leaf, ComponentCompiledCommand);
         expect(compiled_leaf?.full_path).to_equal(['root2', 'sub', 'leaf'], 'new path');
         expect(world.component_has(root1, ComponentCompiledCommand)).to_be(true, 'root1 now leaf');
         expect(world.component_has(root2, ComponentCompiledCommand)).to_be(false, 'root2 not leaf');
      });

      it('should not compile a node that has an invalid child', async () => {
         const parent = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'parent' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }]
            ]
         });

         const invalid_child = await world.entity_spawn_direct({
            components: [
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentParentCommand, { target_entity_id: parent }]
            ]
         });

         await world.tick();

         expect(world.component_has(invalid_child, ComponentCompiledCommand)).to_be(false, 'invalid child not compiled');
         expect(world.component_has(parent, ComponentCompiledCommand)).to_be(true, 'parent compiled as leaf despite invalid child');

         const compiled_parent = world.component_get(parent, ComponentCompiledCommand);
         expect(compiled_parent?.full_path).to_equal(['parent'], 'parent path check');
      });
   });
}