'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/ecs/default_plugins.ts
 */

import type { IWorld } from '@self/types/world';
import type { System } from '@self/types/system';
import { Plugin } from '@self/types/plugin';
import { Schedule } from '@self/types/schedule';

import type { Scheduler } from '@self/scheduler';

import { SystemCycleReactivity } from '@self/ecs/systems/cycle_reactivity';
import { SystemApplyCommands } from '@self/ecs/systems/apply_commands';
import { SystemHistoryCapture } from '@self/ecs/systems/history_capture';

import { SystemRelationshipChildOfAdded, SystemRelationshipChildOfRemoved } from '@self/ecs/systems/events/relationship/child_of';
import { SystemRelationshipMemberOfAdded, SystemRelationshipMemberOfRemoved } from '@self/ecs/systems/events/relationship/member_of';
import { SystemTagAdded, SystemTagRemoved } from '@self/ecs/systems/events/collaring/tags';

import { ResourceRelationshipRegistry } from '@self/ecs/resources/relationship';

import { ComponentChildOf } from '@self/ecs/components/relationship/child_of';
import { ComponentChildren } from '@self/ecs/components/relationship/children';
import { ComponentGroupMembers } from '@self/ecs/components/grouping/group_members';
import { ComponentMemberOf } from '@self/ecs/components/grouping/member_of';

import { relationship_register } from '@self/operations/relationship';

export async function register_in_all_flush_schedules(
   scheduler: Scheduler,
   systems: System[]
) {
   const systems_to_add: [Schedule, System][] = [];

   const flush_schedules = [
      Schedule.FirstStartupFlush,
      Schedule.PreStartupFlush,
      Schedule.StartupFlush,
      Schedule.PostStartupFlush,
      Schedule.LastStartupFlush,
      //
      Schedule.RenderFirstUpdateFlush,
      Schedule.RenderPreUpdateFlush,
      Schedule.RenderUpdateFlush,
      Schedule.RenderPostUpdateFlush,
      Schedule.RenderLastUpdateFlush,
      //
      Schedule.FixedFirstUpdateFlush,
      Schedule.FixedPreUpdateFlush,
      Schedule.FixedUpdateFlush,
      Schedule.FixedPostUpdateFlush,
      Schedule.FixedLastUpdateFlush,
      //
      Schedule.SubtickFlush
   ];

   for (const system of systems) {
      for (const schedule of flush_schedules) {
         systems_to_add.push([schedule, system]);
      }
   }

   await scheduler.system_add_multiple(systems_to_add);
}

export async function register_in_all_logic_schedules(
   scheduler: Scheduler,
   systems: System[]
) {
   const systems_to_add: [Schedule, System][] = [];

   const logic_schedules = [
      Schedule.FirstStartup,
      Schedule.PreStartup,
      Schedule.Startup,
      Schedule.PostStartup,
      Schedule.LastStartup,
      //
      Schedule.RenderFirstUpdate,
      Schedule.RenderPreUpdate,
      Schedule.RenderUpdate,
      Schedule.RenderPostUpdate,
      Schedule.RenderLastUpdate,
      //
      Schedule.FixedFirstUpdate,
      Schedule.FixedPreUpdate,
      Schedule.FixedUpdate,
      Schedule.FixedPostUpdate,
      Schedule.FixedLastUpdate,
      //
      Schedule.Subtick
   ];

   for (const system of systems) {
      for (const schedule of logic_schedules) {
         systems_to_add.push([schedule, system]);
      }
   }

   await scheduler.system_add_multiple(systems_to_add);
}

export class DefaultPlugins extends Plugin {
   async build(
      world: IWorld
   ) {
      const relationship_registry = world.storage.get(ResourceRelationshipRegistry)!;

      relationship_register(
         relationship_registry,
         //
         ComponentChildOf,
         ComponentChildren,
         {
            linked_spawn: true
         }
      );

      relationship_register(
         relationship_registry,
         //
         ComponentMemberOf,
         ComponentGroupMembers,
         {
            linked_spawn: false
         }
      );

      await register_in_all_flush_schedules(
         this.scheduler,
         [
            new SystemApplyCommands(),
         ]
      );

      await this.scheduler.system_add_multiple([
         [[Schedule.LastStartupFlush, Schedule.FixedLastUpdateFlush, Schedule.RenderLastUpdateFlush], new SystemCycleReactivity()],
         [[Schedule.LastStartupFlush, Schedule.FixedLastUpdate, Schedule.RenderLastUpdate], new SystemHistoryCapture()],
      ]);

      await register_in_all_logic_schedules(
         this.scheduler,
         [
            new SystemRelationshipChildOfAdded(),
            new SystemRelationshipChildOfRemoved(),
            //
            new SystemRelationshipMemberOfAdded(),
            new SystemRelationshipMemberOfRemoved(),
            //
            new SystemTagAdded(),
            new SystemTagRemoved()
         ]
      );

      return true;
   }
}