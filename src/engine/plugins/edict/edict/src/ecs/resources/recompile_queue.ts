import type { sparseset, t } from '@eldritch-engine/type-utils/guerrero/markers';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { Resource } from '@eldritch-engine/ecs-core/types/resource';

/** a resource that holds a queue of command graph entities that need to be recompiled */
@Reflectable()
export class ResourceRecompileQueue extends Resource {
   /** */
   entities!: t<sparseset>;
}