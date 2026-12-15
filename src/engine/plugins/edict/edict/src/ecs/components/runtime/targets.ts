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