'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/operations/scheduler.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { IWorld } from '@self/types/world';
import { is_fixed_schedule, is_render_schedule, is_flush_schedule, is_reactive_schedule, Schedule, TickGroup, SCHEDULE_TO_NAME } from '@self/types/schedule';

import type { ResourceLoopControl } from '@self/ecs/resources/loop_control';

import {
   type ResourceComponentLastWriteTick,
   type ResourceCurrentSchedule,
   type ResourceDeltaTimeLogical,
   ResourceDeltaTimeLogicalReal,
   type ResourceDeltaTimeRender,
   ResourceDeltaTimeRenderReal,
   type ResourceSystemLastWriteTick,
   ResourceWorldTick
} from '@self/ecs/resources/core';

import {
   EventScheduleEnded,
   EventScheduleStarted
} from '@self/ecs/events/core_events';

export async function scheduler_initialize(
   world: IWorld,
   //
   r_loop: ResourceLoopControl
): Promise<boolean> {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   if (world.initialized) {
      logger.warn('initialize called more than once');
   }

   r_loop.last_any_tick_time_ms = performance.now();

   await world.tick(TickGroup.Startup);

   world.initialized = true;

   return world.initialized;
}

export async function scheduler_tick(
   world: IWorld,
   //
   r_world_tick: ResourceWorldTick,
   r_current_schedule: ResourceCurrentSchedule,
   r_loop: ResourceLoopControl,
   //
   target?: Schedule | TickGroup,
   //
   delta_time?: number,
   real_delta_time?: number
) {
   const now = performance.now();

   async function tick_startup() {
      await world.update(Schedule.FirstStartup);
      await world.update(Schedule.FirstStartupFlush);

      await world.update(Schedule.PreStartup);
      await world.update(Schedule.PreStartupFlush);

      await world.update(Schedule.Startup);
      await world.master_scheduler.initialize_all_systems();
      await world.update(Schedule.StartupFlush);

      await world.update(Schedule.PostStartup);
      await world.update(Schedule.PostStartupFlush);

      await world.update(Schedule.LastStartup);
      await world.update(Schedule.LastStartupFlush);
   }

   async function tick_fixed() {
      // TODO: fix this? tests only pass with it here
      r_world_tick.data++;
      r_loop.last_any_tick_time_ms = now;

      await world.update(Schedule.FixedFirstUpdate, delta_time, real_delta_time);
      await world.update(Schedule.FixedFirstUpdateFlush);

      await world.update(Schedule.FixedPreUpdate, delta_time, real_delta_time);
      await world.update(Schedule.FixedPreUpdateFlush);

      await world.update(Schedule.FixedUpdate, delta_time, real_delta_time);
      await world.update(Schedule.FixedUpdateFlush);

      await world.update(Schedule.FixedPostUpdate, delta_time, real_delta_time);
      await world.update(Schedule.FixedPostUpdateFlush);

      await world.update(Schedule.FixedLastUpdate, delta_time, real_delta_time);
      await world.update(Schedule.FixedLastUpdateFlush);
   }

   async function tick_render() {
      await world.update(Schedule.RenderFirstUpdate, delta_time, real_delta_time);
      await world.update(Schedule.RenderFirstUpdateFlush);

      await world.update(Schedule.RenderPreUpdate, delta_time, real_delta_time);
      await world.update(Schedule.RenderPreUpdateFlush);

      await world.update(Schedule.RenderUpdate, delta_time, real_delta_time);
      await world.update(Schedule.RenderUpdateFlush);

      await world.update(Schedule.RenderPostUpdate, delta_time, real_delta_time);
      await world.update(Schedule.RenderPostUpdateFlush);

      await world.update(Schedule.RenderLastUpdate, delta_time, real_delta_time);
      await world.update(Schedule.RenderLastUpdateFlush);

      r_loop.last_any_tick_time_ms = now;
   }

   async function tick_reactive() {
      const calculated_real_dt = (now - r_loop.last_any_tick_time_ms) / 1000;

      await world.update(Schedule.Subtick, calculated_real_dt, calculated_real_dt);
      await world.update(Schedule.SubtickFlush);

      r_loop.last_any_tick_time_ms = now;
   }

   if (target === Schedule.Subtick) {
      return await tick_reactive();
   }

   if (!target) {
      return await tick_fixed();
   }

   switch (target) {
      case TickGroup.Startup: {
         await tick_startup();

         break;
      }

      case TickGroup.Fixed: {
         await tick_fixed();

         break;
      }

      case TickGroup.Render: {
         await tick_render();

         break;
      }

      default: {
         await world.update(target, delta_time, real_delta_time);

         if (!is_flush_schedule(target)) {
            r_loop.last_any_tick_time_ms = now;
         }
      }
   }

   r_current_schedule.data = undefined;
}

export async function scheduler_run(
   world: IWorld,
   //
   r_loop_control: ResourceLoopControl
): Promise<void> {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   if (r_loop_control.is_running) {
      logger.warn('called while loop is already running');

      return;
   }

   if (!world.initialized) {
      const message = 'called before initialize. please initialize the world first';

      logger.critical(message);
      throw new Error(message);
   }

   r_loop_control.is_running = true;

   const initial_time = performance.now();
   r_loop_control.last_render_time_ms = initial_time;
   r_loop_control.last_fixed_tick_time_ms = initial_time;
   r_loop_control.last_any_tick_time_ms = initial_time;

   /// #if RUNTIME_PLATFORM_SUPPORT === 'browser'
   return new Promise<void>((resolve) => {
      const loop = async () => {
         if (!r_loop_control.is_running) {
            resolve();

            return;
         }

         const now = performance.now();
         const frame_time_ms = now - r_loop_control.last_render_time_ms;
         r_loop_control.last_render_time_ms = now;

         r_loop_control.fixed_update_accumulator += frame_time_ms / 1000;

         if (r_loop_control.fixed_update_accumulator > r_loop_control.max_delta_time_sec) {
            r_loop_control.fixed_update_accumulator = r_loop_control.max_delta_time_sec;
         }

         while (r_loop_control.fixed_update_accumulator >= r_loop_control.fixed_time_step_sec) {
            const delta_time = r_loop_control.fixed_time_step_sec;
            const tick_start_time = performance.now();
            const real_delta_time_sec = (tick_start_time - r_loop_control.last_fixed_tick_time_ms) / 1000;

            r_loop_control.last_fixed_tick_time_ms = tick_start_time;
            r_loop_control.fixed_update_accumulator -= delta_time;

            await world.tick(TickGroup.Fixed, delta_time, real_delta_time_sec);
         }

         const render_delta_time_sec = frame_time_ms / 1000;

         await world.tick(TickGroup.Render, render_delta_time_sec, render_delta_time_sec);

         requestAnimationFrame(loop);
      };

      requestAnimationFrame(loop);
   });
   // @ts-expect-error - ifdef else return
   /// #else
   while (r_loop_control.is_running) {
      const now = performance.now();
      const frame_time_ms = now - r_loop_control.last_render_time_ms;
      r_loop_control.last_render_time_ms = now;

      r_loop_control.fixed_update_accumulator += frame_time_ms / 1000;

      if (r_loop_control.fixed_update_accumulator > r_loop_control.max_delta_time_sec) {
         r_loop_control.fixed_update_accumulator = r_loop_control.max_delta_time_sec;
      }

      while (r_loop_control.fixed_update_accumulator >= r_loop_control.fixed_time_step_sec) {
         const delta_time = r_loop_control.fixed_time_step_sec;
         const tick_start_time = performance.now();
         const real_delta_time_sec = (tick_start_time - r_loop_control.last_fixed_tick_time_ms) / 1000;

         r_loop_control.last_fixed_tick_time_ms = tick_start_time;
         r_loop_control.fixed_update_accumulator -= delta_time;

         await world.tick(TickGroup.Fixed, delta_time, real_delta_time_sec);
      }

      const render_delta_time_sec = frame_time_ms / 1000;
      await world.tick(TickGroup.Render, render_delta_time_sec, render_delta_time_sec);

      const end_of_frame = performance.now();
      const actual_duration_ms = end_of_frame - now;
      const target_ms = r_loop_control.target_frame_time_ms;

      if (actual_duration_ms < target_ms) {
         const wait_ms = target_ms - actual_duration_ms;

         await new Promise(resolve => setTimeout(resolve, wait_ms));
      } else {
         await new Promise(resolve => setTimeout(resolve, 0));
      }
   }
   /// #endif
}

export async function scheduler_stop(
   r_loop_control: ResourceLoopControl
): Promise<void> {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   if (!r_loop_control.is_running) {
      logger.warn('called while not running');

      return;
   }

   logger.trace('requesting main world loop stop...');

   r_loop_control.is_running = false;
}

/** @internal */
export async function execute_plugin_startup_hook(
   world: IWorld,
   //
   schedule: Schedule,
   hook_name: 'first_startup' | 'pre_startup' | 'post_startup' | 'last_startup'
): Promise<void> {
   const logger = default_logger.get_namespaced_logger(`<namespace>::${SCHEDULE_TO_NAME[schedule]}`);

   logger.trace(`calling ${hook_name} hooks for ${world.plugins.size} plugins...`);

   for (const plugin of world.plugins.values()) {
      if (plugin[hook_name]) {
         await plugin[hook_name]!(world);
      }
   }
}

export async function scheduler_update(
   world: IWorld,
   //
   r_system_last_write_tick: ResourceSystemLastWriteTick,
   r_component_last_write_tick: ResourceComponentLastWriteTick,
   r_world_tick: ResourceWorldTick,
   r_delta_time_logical: ResourceDeltaTimeLogical,
   r_delta_time_logical_real: ResourceDeltaTimeLogicalReal,
   r_delta_time_render: ResourceDeltaTimeRender,
   r_delta_time_render_real: ResourceDeltaTimeRenderReal,
   r_current_schedule: ResourceCurrentSchedule,
   //
   schedule: Schedule,
   delta_time?: number,
   real_delta_time?: number
): Promise<void> {
   for (const plugin of world.plugins.values()) {
      plugin.scheduler.process_pending_systems_internal();
   }

   r_current_schedule.data = schedule;

   const event_writer_started = world.storage_backend.event_get_writer(EventScheduleStarted, schedule);

   event_writer_started.send({
      schedule
   });

   world.master_scheduler.rebuild_dirty_schedules();

   const is_logic_phase = !is_flush_schedule(schedule);

   if (
      is_logic_phase
      && (
         is_fixed_schedule(schedule)
         || is_reactive_schedule(schedule)
      )
   ) {
      if (delta_time != null) {
         r_delta_time_logical.data = delta_time;
      }

      const is_fallback = real_delta_time == null;

      const effective_real_delta = is_fallback
         ? delta_time
         : real_delta_time;

      if (effective_real_delta != null) {
         if (r_delta_time_logical_real) {
            r_delta_time_logical_real.data = effective_real_delta;
            r_delta_time_logical_real.is_fallback = is_fallback;
         }
      }
   } else if (
      is_logic_phase
      && is_render_schedule(schedule)
   ) {
      if (delta_time != null) {
         r_delta_time_render.data = delta_time;
      }

      const is_fallback = real_delta_time == null;

      const effective_real_delta = is_fallback
         ? delta_time
         : real_delta_time;

      if (effective_real_delta != null) {
         if (r_delta_time_render_real) {
            r_delta_time_render_real.data = effective_real_delta;
            r_delta_time_render_real.is_fallback = is_fallback;
         }
      }
   }

   await world.master_scheduler.run_schedule(
      schedule,
      {
         sys_last_tick: r_system_last_write_tick,
         comp_last_tick: r_component_last_write_tick,
         world_tick: r_world_tick
      }
   );

   switch (schedule) {
      case Schedule.FirstStartup: {
         await execute_plugin_startup_hook(world, schedule, 'first_startup');

         break;
      }

      case Schedule.PreStartup: {
         await execute_plugin_startup_hook(world, schedule, 'pre_startup');

         break;
      }

      case Schedule.PostStartup: {
         await execute_plugin_startup_hook(world, schedule, 'post_startup');

         break;
      }

      case Schedule.LastStartup: {
         await execute_plugin_startup_hook(world, schedule, 'last_startup');

         break;
      }

      default: {
         break;
      }
   }

   const writer_ended = world.storage_backend.event_get_writer(EventScheduleEnded, schedule);

   writer_ended.send({
      schedule
   });
}

export async function scheduler_cleanup(
   world: IWorld
): Promise<boolean> {
   const logger = default_logger.get_namespaced_logger('<namespace>');

   world.storage_backend.cleanup?.();

   await world.master_scheduler.cleanup_all_systems();

   logger.trace(`calling cleanup hooks for ${world.plugins.size} plugins...`);

   for (const plugin of world.plugins.values()) {
      await plugin.remove?.(world);

      plugin.scheduler.clear();
   }

   world.storage.clear();
   world.plugins.clear();
   world.storage_backend.event_clear_all_channels();

   world.initialized = false;

   logger.trace('world cleanup complete');

   return !world.initialized;
}