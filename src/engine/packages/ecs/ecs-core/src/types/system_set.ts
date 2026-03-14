'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/types/system_set.ts
 */

/**
 * a unique identifier for a group of systems
 * 
 * to define a new set, simply extend this class
 * 
 * @example
 * ```ts
 * export class PhysicsSet extends SystemSet {}
 * ```
 */
export abstract class SystemSet { }

/** type representing the constructor of a system set */
export type SystemSetConstructor = new () => SystemSet;

/** configuration options for a system set */
export interface SystemSetConfig {
   /** this set must run *before* the specified sets */
   before?: SystemSetConstructor[];

   /** this set must run *after* the specified sets */
   after?: SystemSetConstructor[];
}