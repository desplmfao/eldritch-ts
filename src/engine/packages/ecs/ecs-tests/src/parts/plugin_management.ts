'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/parts/plugin_management.ts
 */

import { describe, it, expect, before_each, after_each, mock } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';

import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

let hook_execution_order: string[] = [];

export class PluginA extends Plugin {
   build = async () => true;

   override pre_startup = mock(async () => {
      hook_execution_order.push(`${PluginA.name}::pre_startup`);
   });
}

export class PluginB extends Plugin {
   override dependencies = [PluginA];

   build = async () => true;

   override post_startup = mock(async () => {
      hook_execution_order.push(`${PluginB.name}::post_startup`);
   });
}

export class PluginC extends Plugin {
   build = async () => true;

   override remove = mock(async () => {
      hook_execution_order.push(`${PluginC.name}::remove`);
   });
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('plugin management', () => {
      let world: World;

      before_each(() => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 2
            }
         });

         hook_execution_order = [];
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('should successfully add plugins in the correct dependency order', async () => {
         const plugin_a = new PluginA();
         const plugin_b = new PluginB();
         const plugin_c = new PluginC();

         await world.add_plugins([
            new DefaultPlugins(),
            [
               plugin_a,
               plugin_b,
               plugin_c
            ]
         ]);

         expect(world.plugins.has(PluginA)).to_be(true, 'PluginA registered');
         expect(world.plugins.has(PluginB)).to_be(true, 'PluginB registered');
         expect(world.plugins.has(PluginC)).to_be(true, 'PluginC registered');
      });

      /// #if IS_SAFETY_ENABLED
      it('should throw an error if a plugin dependency is not met', async () => {
         const plugin_b = new PluginB();

         expect(world.add_plugin(plugin_b)).rejects.to_throw(
            new Error(`failed to add plugin 'PluginB': dependency 'PluginA' is not registered. add the dependency plugin first`),
            'should enforce plugin dependencies'
         );

         expect(world.plugins.has(PluginB)).to_be(false, 'PluginB should not be added if dependency fails');
      });
      /// #endif

      it('should call plugin lifecycle hooks during world initialization', async () => {
         const plugin_a = new PluginA();
         const plugin_b = new PluginB();

         await world.add_plugins([new DefaultPlugins(), plugin_a, plugin_b]);
         await world.initialize();

         expect(plugin_a.pre_startup).to_have_been_called_times(1, `${PluginA.name} pre_startup called`);
         expect(plugin_b.post_startup).to_have_been_called_times(1, `${PluginB.name} post_startup called`);

         expect(hook_execution_order).to_equal([`${PluginA.name}::pre_startup`, `${PluginB.name}::post_startup`], 'lifecycle hooks should run in chronological schedule order');
      });

      it('should call the remove hook on all plugins during world cleanup', async () => {
         const plugin_a = new PluginA();
         const plugin_b = new PluginB();
         const plugin_c = new PluginC();

         await world.add_plugins([new DefaultPlugins(), plugin_a, plugin_b, plugin_c]);
         await world.cleanup();

         expect(plugin_c.remove).to_have_been_called_times(1, 'PluginC remove hook called');
      });
   });
}