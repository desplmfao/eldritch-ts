'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/backends/ecs-storage-backend-archetype-tests/src/run_ecs_tests.ts
 */

import { run_all_tests } from '@eldritch-engine/ecs-tests/index';

import { WorldStorageBackendArchetype } from '@eldritch-engine/ecs-storage-backend-archetype/index';

export async function make_test() {
   await run_all_tests(new WorldStorageBackendArchetype());
}