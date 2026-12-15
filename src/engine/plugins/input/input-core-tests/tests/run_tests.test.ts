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