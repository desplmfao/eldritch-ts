'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/test/src/state.ts
 */

import type { SuiteDefinition } from '@self/types';

export const root_suite: SuiteDefinition = {
   name: 'root',
   tests: [],
   children: [],
   before_each: [],
   after_each: [],
   before_all: [],
   after_all: [],
};

export const state = {
   current_suite: root_suite,
   global_call_counter: 0,
};