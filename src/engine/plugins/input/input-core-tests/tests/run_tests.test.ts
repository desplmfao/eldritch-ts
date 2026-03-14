'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/input/input-core-tests/tests/run_tests.test.ts
 */

import { WorldStorageBackendArchetype } from '@eldritch-engine/ecs-storage-backend-archetype';

import { make_test as test_edge_cases } from '@self/edge_cases';
import { make_test as test_input_subtick_latency } from '@self/input_subtick_latency';
import { make_test as test_world_input_api } from '@self/world_input_api';

async function main() {
   const backend = new WorldStorageBackendArchetype();

   await test_edge_cases(backend);
   await test_input_subtick_latency(backend);
   await test_world_input_api(backend);
}

await main();