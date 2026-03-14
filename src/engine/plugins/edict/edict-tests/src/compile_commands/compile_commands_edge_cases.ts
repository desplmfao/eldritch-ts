'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict-tests/src/compile_commands/compile_commands_edge_cases.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import { get_component_id } from '@eldritch-engine/ecs-core/registries';

import { ComponentName } from '@eldritch-engine/plugin-edict/ecs/components/name';
import { ComponentCommandNode, CommandNodeType } from '@eldritch-engine/plugin-edict/ecs/components/command_node';
import { ComponentParentCommand } from '@eldritch-engine/plugin-edict/ecs/components/relationship/subcommand/parent_command';
import { ComponentAliasOf } from '@eldritch-engine/plugin-edict/ecs/components/relationship/alias/alias_of';
import { ComponentCompiledCommand } from '@eldritch-engine/plugin-edict/ecs/components/runtime/compiled_command';
import { ComponentPermission } from '@eldritch-engine/plugin-edict/ecs/components/markers/permission';

import { PluginEdict } from '@eldritch-engine/plugin-edict/ecs/plugin';

@Reflectable()
export class PermissionSuperuser extends ComponentPermission {
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('edict - edge cases and complex interactions', () => {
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

      it('should not compile and should handle circular alias dependencies gracefully', async () => {
         const alias_a = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'alias_a' }],
               [ComponentCommandNode, { type: CommandNodeType.Alias }],
            ]
         });

         const alias_b = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'alias_b' }],
               [ComponentCommandNode, { type: CommandNodeType.Alias }],
               [ComponentAliasOf, { target_path: ['alias_a'] }],
            ]
         });

         await world.component_add_multiple_direct(
            alias_a,
            [
               [ComponentAliasOf, { target_path: ['alias_b'] }],
            ]
         );

         await world.tick();

         const compiled_a = world.component_get(alias_a, ComponentCompiledCommand);
         const compiled_b = world.component_get(alias_b, ComponentCompiledCommand);

         expect(compiled_a).to_be_undefined('circular alias a not compiled');
         expect(compiled_b).to_be_undefined('circular alias b not compiled');
      });

      it('should not compile an alias pointing to a non-leaf node', async () => {
         const parent = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'parent' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
            ]
         });

         const child = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'child' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentParentCommand, { target_entity_id: parent }],
            ]
         });

         const alias_to_parent = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'alias' }],
               [ComponentCommandNode, { type: CommandNodeType.Alias }],
               [ComponentAliasOf, { target_path: ['parent'] }],
            ]
         });

         await world.tick();

         expect(world.component_has(parent, ComponentCompiledCommand)).to_be(false, 'parent not leaf, not compiled');
         expect(world.component_has(alias_to_parent, ComponentCompiledCommand)).to_be(false, 'alias to non-leaf not compiled');
      });

      it('should compile an alias when its target becomes a leaf node', async () => {
         const parent = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'parent' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [PermissionSuperuser, {}],
            ]
         });

         const child = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'child' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [ComponentParentCommand, { target_entity_id: parent }],
            ]
         });

         const alias_to_parent = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'alias' }],
               [ComponentCommandNode, { type: CommandNodeType.Alias }],
               [ComponentAliasOf, { target_path: ['parent'] }],
            ]
         });

         expect(world.component_has(alias_to_parent, ComponentCompiledCommand)).to_be(false, 'initially not compiled');

         await world.entity_delete_direct(child);

         await world.tick();

         expect(world.component_has(parent, ComponentCompiledCommand)).to_be(true, 'parent compiled as leaf');

         const compiled_alias = world.component_get(alias_to_parent, ComponentCompiledCommand);
         expect(compiled_alias).to_be_defined('alias compiled after target became leaf');
         expect(compiled_alias?.full_path).to_equal(['alias'], 'alias path');
         expect(compiled_alias?.permission_tag_ids).to_contain(get_component_id(PermissionSuperuser), 'permission inherited');
      });

      it('should correctly re-compile an alias when it is re-parented', async () => {
         const root1 = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'root1' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
            ]
         });

         const root2 = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'root2' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
            ]
         });

         const target = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'target' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
               [PermissionSuperuser, {}],
            ]
         });

         const alias = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'myalias' }],
               [ComponentCommandNode, { type: CommandNodeType.Alias }],
               [ComponentAliasOf, { target_path: ['target'] }],
               [ComponentParentCommand, { target_entity_id: root1 }],
            ]
         });

         await world.tick();

         let compiled_alias = world.component_get(alias, ComponentCompiledCommand);
         expect(compiled_alias).to_be_defined('initial compile');
         expect(compiled_alias?.full_path).to_equal(['root1', 'myalias'], 'initial path');
         expect(compiled_alias?.permission_tag_ids).to_contain(get_component_id(PermissionSuperuser), 'initial perm');

         await world.component_add_multiple_direct(
            alias,
            [
               [ComponentParentCommand, { target_entity_id: root2 }],
            ]
         );

         await world.tick();

         compiled_alias = world.component_get(alias, ComponentCompiledCommand);
         expect(compiled_alias).to_be_defined('compiled after reparent');
         expect(compiled_alias?.full_path).to_equal(['root2', 'myalias'], 'new path');
         expect(compiled_alias?.permission_tag_ids).to_contain(get_component_id(PermissionSuperuser), 'perm preserved');
      });

      it('should de-compile an alias if its ComponentName is removed', async () => {
         const target = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'target' }],
               [ComponentCommandNode, { type: CommandNodeType.Literal }],
            ]
         });

         const alias = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'myalias' }],
               [ComponentCommandNode, { type: CommandNodeType.Alias }],
               [ComponentAliasOf, { target_path: ['target'] }],
            ]
         });

         await world.tick();

         expect(world.component_has(alias, ComponentCompiledCommand)).to_be(true, 'compiled');

         await world.component_remove_multiple_direct(alias, [ComponentName]);

         await world.tick();

         expect(world.component_has(alias, ComponentCompiledCommand)).to_be(false, 'de-compiled');
      });

      it('should not compile a malformed alias missing its ComponentAliasOf', async () => {
         const malformed_alias = await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'malformed' }],
               [ComponentCommandNode, { type: CommandNodeType.Alias }],
            ]
         });

         await world.tick();

         expect(world.component_has(malformed_alias, ComponentCompiledCommand)).to_be(false, 'not compiled');
      });
   });
}