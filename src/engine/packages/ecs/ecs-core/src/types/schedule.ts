'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/types/schedule.ts
 */

export const enum TickGroup {
   Startup = -3,
   Fixed = -2,
   Render = -1
};

export const enum Schedule {
   FirstStartup,
   FirstStartupFlush,
   PreStartup,
   PreStartupFlush,
   Startup,
   StartupFlush,
   PostStartup,
   PostStartupFlush,
   LastStartup,
   LastStartupFlush,

   RenderFirstUpdate,
   RenderFirstUpdateFlush,
   RenderPreUpdate,
   RenderPreUpdateFlush,
   RenderUpdate,
   RenderUpdateFlush,
   RenderPostUpdate,
   RenderPostUpdateFlush,
   RenderLastUpdate,
   RenderLastUpdateFlush,

   FixedFirstUpdate,
   FixedFirstUpdateFlush,
   FixedPreUpdate,
   FixedPreUpdateFlush,
   FixedUpdate,
   FixedUpdateFlush,
   FixedPostUpdate,
   FixedPostUpdateFlush,
   FixedLastUpdate,
   FixedLastUpdateFlush,

   Subtick,
   SubtickFlush,

   /** @internal */
   zzz_length,
}

// todo: figure out what ifdef we should use here, would require safety ifdef here too due to error throws having refs
export const SCHEDULE_TO_NAME = [
   'FirstStartup',
   'FirstStartupFlush',
   'PreStartup',
   'PreStartupFlush',
   'Startup',
   'StartupFlush',
   'PostStartup',
   'PostStartupFlush',
   'LastStartup',
   'LastStartupFlush',

   'RenderFirstUpdate',
   'RenderFirstUpdateFlush',
   'RenderPreUpdate',
   'RenderPreUpdateFlush',
   'RenderUpdate',
   'RenderUpdateFlush',
   'RenderPostUpdate',
   'RenderPostUpdateFlush',
   'RenderLastUpdate',
   'RenderLastUpdateFlush',

   'FixedFirstUpdate',
   'FixedFirstUpdateFlush',
   'FixedPreUpdate',
   'FixedPreUpdateFlush',
   'FixedUpdate',
   'FixedUpdateFlush',
   'FixedPostUpdate',
   'FixedPostUpdateFlush',
   'FixedLastUpdate',
   'FixedLastUpdateFlush',

   'Subtick',
   'SubtickFlush',

   'zzz_length'
] as const;

export function is_fixed_schedule(schedule: Schedule): boolean {
   switch (schedule) {
      case Schedule.FixedFirstUpdate:
      case Schedule.FixedFirstUpdateFlush:
      case Schedule.FixedPreUpdate:
      case Schedule.FixedPreUpdateFlush:
      case Schedule.FixedUpdate:
      case Schedule.FixedUpdateFlush:
      case Schedule.FixedPostUpdate:
      case Schedule.FixedPostUpdateFlush:
      case Schedule.FixedLastUpdate:
      case Schedule.FixedLastUpdateFlush: {
         return true;
      }

      default: {
         return false;
      }
   }
}

export function is_render_schedule(schedule: Schedule): boolean {
   switch (schedule) {
      case Schedule.RenderFirstUpdate:
      case Schedule.RenderFirstUpdateFlush:
      case Schedule.RenderPreUpdate:
      case Schedule.RenderPreUpdateFlush:
      case Schedule.RenderUpdate:
      case Schedule.RenderUpdateFlush:
      case Schedule.RenderPostUpdate:
      case Schedule.RenderPostUpdateFlush:
      case Schedule.RenderLastUpdate:
      case Schedule.RenderLastUpdateFlush: {
         return true;
      }

      default: {
         return false;
      }
   }
}

export function is_reactive_schedule(schedule: Schedule): boolean {
   switch (schedule) {
      case Schedule.Subtick:
      case Schedule.SubtickFlush: {
         return true;
      }

      default: {
         return false;
      }
   }
}

export function is_startup_schedule(schedule: Schedule): boolean {
   switch (schedule) {
      case Schedule.FirstStartup:
      case Schedule.PreStartup:
      case Schedule.Startup:
      case Schedule.PostStartup:
      case Schedule.LastStartup: {
         return true;
      }

      default: {
         return false;
      }
   }
}

export function is_flush_schedule(schedule: Schedule): boolean {
   switch (schedule) {
      case Schedule.FirstStartupFlush:
      case Schedule.PreStartupFlush:
      case Schedule.StartupFlush:
      case Schedule.PostStartupFlush:
      case Schedule.LastStartupFlush:
      case Schedule.FixedFirstUpdateFlush:
      case Schedule.FixedPreUpdateFlush:
      case Schedule.FixedUpdateFlush:
      case Schedule.FixedPostUpdateFlush:
      case Schedule.FixedLastUpdateFlush:
      case Schedule.RenderFirstUpdateFlush:
      case Schedule.RenderPreUpdateFlush:
      case Schedule.RenderUpdateFlush:
      case Schedule.RenderPostUpdateFlush:
      case Schedule.RenderLastUpdateFlush:
      case Schedule.SubtickFlush: {
         return true;
      }

      default: {
         return false;
      }
   }
}