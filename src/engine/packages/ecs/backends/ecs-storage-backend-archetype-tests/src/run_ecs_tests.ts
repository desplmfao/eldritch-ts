import { run_all_tests } from '@eldritch-engine/ecs-tests/index';

import { WorldStorageBackendArchetype } from '@eldritch-engine/ecs-storage-backend-archetype/index';

export async function make_test() {
   await run_all_tests(new WorldStorageBackendArchetype());
}