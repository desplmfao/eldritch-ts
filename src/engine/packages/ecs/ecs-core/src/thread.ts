'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/thread.ts
 */

/** */
export const IS_WORKER = typeof WorkerGlobalScope !== 'undefined'
   && typeof self !== 'undefined'
   && self instanceof WorkerGlobalScope;

/** placebo logic for now */
export const THREAD_ID = IS_WORKER
   ? 1 // change this
   : 0;

/** */
export class Thread { }