'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict-tests/tests/run_tests.test.ts
 */

import { WorldStorageBackendArchetype } from '@eldritch-engine/ecs-storage-backend-archetype';

import { make_test as test_command_execution } from '@self/command_execution/command_execution';
import { make_test as test_command_execution_edge_cases } from '@self/command_execution/command_execution_edge_cases';
import { make_test as test_system_command } from '@self/command_execution/system_command';

import { make_test as test_command_feedback } from '@self/command_feedback';
import { make_test as test_command_matching } from '@self/command_matching';

import { make_test as test_command_parsing } from '@self/command_parsing/command_parsing';
import { make_test as test_command_parsing_optional } from '@self/command_parsing/command_parsing_optional';
import { make_test as test_command_parsing_validation } from '@self/command_parsing/command_parsing_validation';

import { make_test as test_command_parsing_enum } from '@self/command_parsing/types/command_parsing_enum';
import { make_test as test_command_parsing_enum_dynamic } from '@self/command_parsing/types/command_parsing_enum_dynamic';
import { make_test as test_command_parsing_greedy } from '@self/command_parsing/types/command_parsing_greedy';
import { make_test as test_command_parsing_quoted } from '@self/command_parsing/types/command_parsing_quoted';

import { make_test as test_command_permissions } from '@self/command_permissions';
import { make_test as test_command_spawn_defer } from '@self/command_spawn_defer';

import { make_test as test_command_suggestions } from '@self/command_suggestions/command_suggestions';
import { make_test as test_command_suggestions_async } from '@self/command_suggestions/command_suggestions_async';

import { make_test as test_command_trie } from '@self/command_trie';

import { make_test as test_compile_commands } from '@self/compile_commands/compile_commands';
import { make_test as test_compile_commands_advanced } from '@self/compile_commands/compile_commands_advanced_interactions';
import { make_test as test_compile_commands_alias } from '@self/compile_commands/compile_commands_alias';
import { make_test as test_compile_commands_edge_cases } from '@self/compile_commands/compile_commands_edge_cases';

async function main() {
   const backend = new WorldStorageBackendArchetype();

   await test_compile_commands(backend);
   await test_compile_commands_alias(backend);
   await test_compile_commands_advanced(backend);
   await test_compile_commands_edge_cases(backend);

   await test_command_trie(backend);

   await test_command_matching(backend);
   await test_command_permissions(backend);

   await test_command_parsing(backend);
   await test_command_parsing_optional(backend);
   await test_command_parsing_validation(backend);
   await test_command_parsing_enum(backend);
   await test_command_parsing_enum_dynamic(backend);
   await test_command_parsing_greedy(backend);
   await test_command_parsing_quoted(backend);

   await test_command_execution(backend);
   await test_command_execution_edge_cases(backend);
   await test_system_command(backend);

   await test_command_feedback(backend);
   await test_command_spawn_defer(backend);

   await test_command_suggestions(backend);
   await test_command_suggestions_async(backend);
}

await main();