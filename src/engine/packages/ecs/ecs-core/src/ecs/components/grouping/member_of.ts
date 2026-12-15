import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { RelationshipBase } from '@self/types/relationship';
import { entity_id_none, type EntityId } from '@self/types/entity';

@Reflectable()
export class ComponentMemberOf extends RelationshipBase {
   /** the entity id of the logical group this entity is a member of */
   target_entity_id: EntityId = entity_id_none;
}