import type { sparseset, t } from '@eldritch-engine/type-utils/guerrero/markers';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { RelationshipTargetBase } from '@self/types/relationship';

@Reflectable()
export class ComponentGroupMembers extends RelationshipTargetBase {
   /** list of entity ids that are members of this logical group */
   source_entities!: t<sparseset>;
}