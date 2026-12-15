import type { sparseset, t } from '@eldritch-engine/type-utils/guerrero/markers';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { RelationshipTargetBase } from '@eldritch-engine/ecs-core/types/relationship';

@Reflectable()
export class ComponentSubcommands extends RelationshipTargetBase {
   /** list of child command node entity ids */
   source_entities!: t<sparseset>;
}