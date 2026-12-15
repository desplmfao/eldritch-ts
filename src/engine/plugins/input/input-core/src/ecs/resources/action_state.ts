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