'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/input/input-core/src/ecs/resources/action_state.ts
 */

import { Resource } from '@eldritch-engine/ecs-core/types/resource';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, u32, map, str } from '@eldritch-engine/type-utils/guerrero/markers';

import { ActionData } from '@self/types/input';

/** resource storing the current state of all registered game actions */
@Reflectable()
export class ResourceActionState extends Resource {
   /** */
   state!: t<map<str, map<u32, ActionData>>>;
}