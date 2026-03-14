'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict/src/ecs/components/runtime/targets.ts
 */

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, sparseset } from '@eldritch-engine/type-utils/guerrero/markers';

import { RelationshipTargetBase } from '@eldritch-engine/ecs-core/types/relationship';

@Reflectable()
export class ComponentCommandMatches extends RelationshipTargetBase {
   /** transient entities currently in the matching/resolving phase for this command */
   source_entities!: t<sparseset>;
}

@Reflectable()
export class ComponentCommandParses extends RelationshipTargetBase {
   /** transient entities currently in the permission/parsing phase for this command */
   source_entities!: t<sparseset>;
}

@Reflectable()
export class ComponentCommandInvocations extends RelationshipTargetBase {
   /** transient entities currently being executed for this command */
   source_entities!: t<sparseset>;
}