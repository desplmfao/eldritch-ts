'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/types/system.ts
 */

import type { MaybePromise } from '@eldritch-engine/type-utils/index';

import type { IWorld } from '@self/types/world';
import type { SystemSetConstructor } from '@self/types/system_set';
import type { ComponentConstructor } from '@self/types/component';

export type SystemConstructorParameters<S> =
   (S extends new (
      ...args: infer P
   ) => unknown
      ? P
      : never);

export type SystemConstructor<S extends System = System> =
   new (
      ...args: SystemConstructorParameters<S>
   ) => S;

/** defines dependencies for systems */
export interface SystemDependencies {
   /**
    * system constructors that must run before this one within the same schedule phase
    * 
    * used by the MasterScheduler to build the execution dag
    */
   readonly systems?: SystemConstructor[];

   /** 
    * components this system reads from or writes to
    * 
    * used for change detection and can be used for intra-plugin validation
    */
   readonly components?: ComponentConstructor[];
}

export type RunCondition = (world: IWorld) => MaybePromise<boolean>;

export abstract class System {
   /** execution order hint (for sequential runs and inter-schedule ordering) */
   readonly order: number = 0;

   /** explicit dependencies and access patterns */
   readonly dependencies: SystemDependencies = {};

   /** the system sets this system belongs to */
   readonly sets: SystemSetConstructor[] = [];

   /** list of conditions that must all return true for the system to run */
   readonly conditions: RunCondition[] = [];

   /** */
   initialize?(...injections: unknown[]): MaybePromise<boolean>;
   /** */
   cleanup?(...injections: unknown[]): MaybePromise<boolean>;

   /** */
   abstract update(...injections: unknown[]): MaybePromise<unknown>;

   /**
    * adds this system to a system set
    * 
    * @param set the class constructor of the set to add this system to
    */
   in_set(set: SystemSetConstructor): this {
      this.sets.push(set);

      return this;
   }

   /**
    * adds a condition that must return true for this system to execute
    * 
    * multiple conditions are treated as an implicit AND (all must pass)
    * 
    * @param condition the condition function
    */
   run_if(condition: RunCondition): this {
      this.conditions.push(condition);

      return this;
   }

   /**
    * internal lifecycle hook for initializing `Local<T>` class properties
    * 
    * this method is populated by the build system. do not call or override manually
    * 
    * @internal 
    */
   z_$locals_init(...injections: unknown[]): void { }

   /**
    * internal lifecycle hook for freeing `Local<T>` class properties
    * 
    * this method is populated by the build system. do not call or override manually
    * 
    * @internal 
    */
   z_$locals_free(): void { }

   /**
    * automatic resource management hook
    */
   [Symbol.dispose](): void {
      this.z_$locals_free();
   }
}

export type SystemEntry = {
   /** */
   system: System;
   /** */
   order: number;
};