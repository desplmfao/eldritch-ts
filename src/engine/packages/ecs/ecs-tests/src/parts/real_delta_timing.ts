'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-tests/src/parts/real_delta_timing.ts
 */

import { describe, it, expect, before_each, after_each, spy_on, type Mock } from '@eldritch-engine/test/index';

import { World } from '@eldritch-engine/ecs-core/world';

import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';
import { TickGroup } from '@eldritch-engine/ecs-core/types/schedule';

import {
   ResourceDeltaTimeLogical,
   ResourceDeltaTimeLogicalReal,
   ResourceDeltaTimeRender,
   ResourceDeltaTimeRenderReal
} from '@eldritch-engine/ecs-core/ecs/resources/core';

import { ResourceLoopControl } from '@eldritch-engine/ecs-core/ecs/resources/loop_control';
import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('real-time delta tracking', () => {
      let world: World;
      let mock_now: number = 1000;
      let perf_spy: Mock<any>;

      before_each(async () => {
         perf_spy = spy_on(performance, 'now').mock_implementation(() => mock_now);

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
         if (perf_spy) {
            perf_spy.mock.restore();
         }

         await world.cleanup();
      });

      it('should correctly track ResourceDeltaTimeLogicalReal during fixed ticks', async () => {
         const r_logical = world.storage.get(ResourceDeltaTimeLogical)!;
         const r_logical_real = world.storage.get(ResourceDeltaTimeLogicalReal)!;
         const r_loop = world.storage.get(ResourceLoopControl)!;

         const fixed_step = r_loop.fixed_time_step_sec;

         mock_now += 100;
         const real_delta_1 = 100 / 1000;

         await world.tick(TickGroup.Fixed, fixed_step, real_delta_1);

         expect(r_logical.data).to_be_close_to(fixed_step, 5, 'logical delta should be the constant fixed step');
         expect(r_logical_real.data).to_be_close_to(0.1, 5, 'logical real delta should reflect the 100ms wall-clock jump');
         expect(r_logical_real.is_fallback).to_be(false, 'should not be using fallback for tick 1');

         mock_now += 50;
         const real_delta_2 = 50 / 1000;

         await world.tick(TickGroup.Fixed, fixed_step, real_delta_2);

         expect(r_logical_real.data).to_be_close_to(0.05, 5, 'subsequent logical real delta should reflect interval since last tick');
         expect(r_logical_real.is_fallback).to_be(false, 'should not be using fallback for tick 2');
      });

      it('should correctly track ResourceDeltaTimeRenderReal during render ticks', async () => {
         const r_render = world.storage.get(ResourceDeltaTimeRender)!;
         const r_render_real = world.storage.get(ResourceDeltaTimeRenderReal)!;

         const frame_time_ms = 33.333;
         const frame_time_sec = frame_time_ms / 1000;

         mock_now += frame_time_ms;

         await world.tick(TickGroup.Render, frame_time_sec, frame_time_sec);

         expect(r_render.data).to_be_close_to(frame_time_sec, 5, 'render delta match');
         expect(r_render_real.data).to_be_close_to(frame_time_sec, 5, 'render real delta match');
         expect(r_render_real.is_fallback).to_be(false, 'should not be using fallback');
      });

      it('should initialize real delta resources with -1 before any ticks occur', () => {
         const r_logical_real = world.storage.get(ResourceDeltaTimeLogicalReal)!;
         const r_render_real = world.storage.get(ResourceDeltaTimeRenderReal)!;

         expect(r_logical_real.data).to_be(-1, 'uninitialized logical real');
         expect(r_render_real.data).to_be(-1, 'uninitialized render real');
      });

      it('should handle zero time passage gracefully', async () => {
         const r_logical_real = world.storage.get(ResourceDeltaTimeLogicalReal)!;

         await world.tick(TickGroup.Fixed, 0.016, 0);

         expect(r_logical_real.data).to_be(0, 'real delta should be 0 if no wall-clock time passed');
         expect(r_logical_real.is_fallback).to_be(false, 'should not be using fallback even if 0');
      });

      it('should use fallback if real_delta_time is not provided', async () => {
         const r_logical_real = world.storage.get(ResourceDeltaTimeLogicalReal)!;

         await world.tick(TickGroup.Fixed, 0.016);

         expect(r_logical_real.data).to_be_close_to(0.016, 5, 'should use logical delta as fallback');
         expect(r_logical_real.is_fallback).to_be(true, 'is_fallback should be true');
      });
   });
}