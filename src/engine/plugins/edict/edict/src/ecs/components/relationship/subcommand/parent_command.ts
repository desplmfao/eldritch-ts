import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { entity_id_none, type EntityId } from '@eldritch-engine/ecs-core/types/entity';
import { RelationshipBase } from '@eldritch-engine/ecs-core/types/relationship';

@Reflectable()
export class ComponentParentCommand extends RelationshipBase {
   /** the entity id of the parent command node */
   target_entity_id: EntityId = entity_id_none;
}