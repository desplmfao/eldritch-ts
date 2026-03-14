'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/ecs/resources/relationship.ts
 */

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { Resource } from '@self/types/resource';
import type { RelationshipMetadata } from '@self/types/relationship';

/** registry to link Relationship types with their targets and metadata */
@Reflectable()
export class ResourceRelationshipRegistry extends Resource {
   /** maps relationship component id -> metadata */
   by_relationship_type = new Map<number, RelationshipMetadata>();

   /** maps target component id -> metadata */
   by_target_type = new Map<number, RelationshipMetadata>();

   override free(): void {
      this.by_relationship_type.clear();
      this.by_target_type.clear();
   }
}