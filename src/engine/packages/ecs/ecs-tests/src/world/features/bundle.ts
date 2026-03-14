'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/world/features/bundle.ts
 */

import { describe, it, expect, before_each, after_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { f32, str, t } from '@eldritch-engine/type-utils/guerrero/markers';

import { World } from '@eldritch-engine/ecs-core/world';

import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import type { Bundle } from '@eldritch-engine/ecs-core/types/bundle';
import { Component } from '@eldritch-engine/ecs-core/types/component';
import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

@Reflectable()
export class Pos extends Component {
   x: t<f32> = 0;
   y: t<f32> = 0;
}

@Reflectable()
export class Vel extends Component {
   vx: t<f32> = 0;
   vy: t<f32> = 0;
}

@Reflectable()
export class Sprite extends Component {
   path: t<str> = '';
}

@Reflectable()
export class Name extends Component {
   value: t<str> = 'unnamed';
}

export const PhysicsBundle: Bundle = [
   [Pos, { x: 10, y: 20 }],
   [Vel, { vx: 1, vy: 1 }]
];

export const RenderBundle: Bundle = [
   [Sprite, { path: 'hero.png' }]
];

export const PlayerBundle: Bundle = [
   PhysicsBundle,
   RenderBundle,
   [Name, { value: 'Player 1' }]
];

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('bundles', () => {
      let world: World;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 2
            }
         });

         await world.add_plugins([
            new DefaultPlugins()
         ]);

         await world.initialize();
      });

      after_each(async () => {
         await world.cleanup();
      });

      it('should spawn entity from a simple flat bundle', async () => {
         const id = await world.entity_spawn_direct({
            bundles: [PhysicsBundle]
         });

         expect(world.component_has(id, Pos)).to_be(true, 'Pos component exists');
         expect(world.component_has(id, Vel)).to_be(true, 'Vel component exists');

         const pos = world.component_get(id, Pos);
         expect(pos?.x).to_be(10, 'Pos initialized correctly');
      });

      it('should spawn entity from nested bundles', async () => {
         const id = await world.entity_spawn_direct({
            bundles: [PlayerBundle]
         });

         expect(world.component_has(id, Pos)).to_be(true, 'Nested Pos exists');
         expect(world.component_has(id, Sprite)).to_be(true, 'Nested Sprite exists');
         expect(world.component_has(id, Name)).to_be(true, 'Direct bundle component exists');

         const sprite = world.component_get(id, Sprite);
         expect(sprite?.path).to_be('hero.png', 'Sprite initialized correctly');
      });

      it('should allow explicit components to override bundle defaults', async () => {
         const id = await world.entity_spawn_direct({
            bundles: [PhysicsBundle],
            components: [
               [Pos, { x: 999 }]
            ]
         });

         const pos = world.component_get(id, Pos);
         expect(pos?.x).to_be(999, 'Explicit component override should win');
         expect(pos?.y).to_be(0, 'Explicit override defaults for missing props (y=0)');

         const vel = world.component_get(id, Vel);
         expect(vel?.vx).to_be(1, 'Non-overridden bundle component should remain');
      });

      it('should handle mixing bundles and components in deferred spawn', async () => {
         world.entity_spawn_defer({
            bundles: [RenderBundle],
            components: [[Name, { value: 'Deferred' }]]
         });

         await world.tick();

         const id = world.entity_find_direct([Sprite, Name]);
         expect(id).to_be_defined('Deferred entity spawned');

         const name = world.component_get(id!, Name);
         expect(name?.value).to_be('Deferred', 'Components applied');

         const sprite = world.component_get(id!, Sprite);
         expect(sprite?.path).to_be('hero.png', 'Bundle applied');
      });
   });
}