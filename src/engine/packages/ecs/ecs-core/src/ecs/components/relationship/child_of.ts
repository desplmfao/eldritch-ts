import type { t } from '@eldritch-engine/type-utils/guerrero/markers';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { RelationshipBase } from '@self/types/relationship';
import { entity_id_none, type EntityId } from '@self/types/entity';

/** Relationship component indicating this entity is a child of the target entity */
@Reflectable()
export class ComponentChildOf extends RelationshipBase {
   /** the entity id of the parent */
   target_entity_id: t<EntityId> = entity_id_none;
}
