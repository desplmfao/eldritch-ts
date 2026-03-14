'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/ecs/conditions.ts
 */

import type { ResourceConstructor } from '@self/types/resource';
import type { IWorld } from '@self/types/world';
import type { RunCondition } from '@self/types/system';

/**
 * runs only if the specified resource exists in the world
 */
export function resource_exists(res: ResourceConstructor): RunCondition {
   return (world: IWorld) => {
      return world.storage.has(res);
   };
}

/**
 * runs only if a specific state machine is in the given state
 */
export function state_in(state_id: number, value: number): RunCondition {
   return (world: IWorld) => {
      return world.state_in(state_id, value);
   };
}

/**
 * runs only in the tick where the state machine entered the given state
 */
export function state_just_entered(state_id: number, value: number): RunCondition {
   return (world: IWorld) => {
      return world.state_just_entered(state_id, value);
   };
}

/**
 * runs only in the tick where the state machine exited the given state
 */
export function state_just_exited(state_id: number, value: number): RunCondition {
   return (world: IWorld) => {
      return world.state_just_exited(state_id, value);
   };
}

/**
 * inverts the result of another condition
 */
export function not(condition: RunCondition): RunCondition {
   return async (world: IWorld) => {
      const result = await condition(world);

      return !result;
   };
}

/**
 * returns true only if ALL provided conditions return true
 */
export function and(...conditions: RunCondition[]): RunCondition {
   return async (world: IWorld) => {
      for (const condition of conditions) {
         if (!(await condition(world))) {
            return false;
         }
      }

      return true;
   };
}

/**
 * returns true if ANY of the provided conditions return true
 */
export function or(...conditions: RunCondition[]): RunCondition {
   return async (world: IWorld) => {
      for (const condition of conditions) {
         if (await condition(world)) {
            return true;
         }
      }

      return false;
   };
}

/**
 * returns true exactly once, then always returns false
 */
export function run_once(): RunCondition {
   let has_run = false;

   return () => {
      if (has_run) {
         return false;
      }

      has_run = true;

      return true;
   };
}