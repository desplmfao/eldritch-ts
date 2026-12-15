import type { sparseset, t } from '@eldritch-engine/type-utils/guerrero/markers';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { RelationshipTargetBase } from '@self/types/relationship';

/** RelationshipTarget component listing the direct children of this entity */
@Reflectable()
export class ComponentChildren extends RelationshipTargetBase {
   /** list of direct child entity ids. managed automatically by the relationship system */
   source_entities!: t<sparseset>;
}
