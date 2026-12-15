import type { str, t } from '@eldritch-engine/type-utils/guerrero/markers';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { Resource } from '@eldritch-engine/ecs-core/types/resource';
import { entity_id_none, type EntityId } from '@eldritch-engine/ecs-core/types/entity';

@Reflectable()
export class RawCommand {
   /** */
   raw_string!: t<str>;

   /** */
   sender_entity_id: t<EntityId> = entity_id_none;
}

/** a resource that holds a queue of raw command strings to be processed */
@Reflectable()
export class ResourceRawCommandInput extends Resource {
   /** */
   queue!: t<RawCommand[]>;
}