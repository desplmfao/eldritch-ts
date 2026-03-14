'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/scripts/compile_tests.ts
 */

import { compile_all_tests } from '@eldritch-engine/builder-core/compile_tests';
import { get_runtime_args } from '@eldritch-engine/utils/std/cli';

const args = get_runtime_args();

const force = args.get_bool('force');
const include_ignored = args.get_bool('include-ignored');
const specific_file = args.get_string('file') ?? args.get_positional(0);

await compile_all_tests({
   force,
   include_ignored,
   specific_file
});