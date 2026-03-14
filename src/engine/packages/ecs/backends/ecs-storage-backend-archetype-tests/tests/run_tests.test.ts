'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/backends/ecs-storage-backend-archetype-tests/tests/run_tests.test.ts
 */

import { make_test as test_archetype } from '@self/archetype';
import { make_test as test_ecs } from '@self/run_ecs_tests';

async function main() {
   test_archetype();

   await test_ecs();
}

await main();