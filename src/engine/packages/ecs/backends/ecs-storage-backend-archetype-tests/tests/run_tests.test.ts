import { make_test as test_archetype } from '@self/archetype';
import { make_test as test_ecs } from '@self/run_ecs_tests';

async function main() {
   test_archetype();

   await test_ecs();
}

await main();