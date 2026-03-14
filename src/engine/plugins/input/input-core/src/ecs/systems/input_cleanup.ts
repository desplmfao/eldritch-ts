'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/input/input-core/src/ecs/systems/input_cleanup.ts
 */

import { System } from '@eldritch-engine/ecs-core/types/system';
import type { Res } from '@eldritch-engine/ecs-core/types/markers';

import { ResourceActionState } from '@self/ecs/resources/action_state';

import { action_state_reset_latched } from '@self/logic/action_state';

export class SystemInputCleanup extends System {
   update(action_state: Res<ResourceActionState>): void {
      action_state_reset_latched(action_state);
   }
}