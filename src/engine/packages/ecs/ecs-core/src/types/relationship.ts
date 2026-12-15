import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { sparseset, t } from '@eldritch-engine/type-utils/guerrero/markers';

import { Component } from '@self/types/component';
import type { EntityId } from '@self/types/entity';

/** metadata stored for each registered relationship type. */
export interface RelationshipMetadata {
   /** the constructor function of the corresponding RelationshipTarget component */
   target_type: string;
   /** the constructor function of the Relationship component itself */
   relationship_type: string;
   /** if true, deleting the target entity will recursively delete source entities */
   linked_spawn: boolean;
}

/** base class for components representing the source of a relationship */
@Reflectable()
export abstract class RelationshipBase extends Component {
   /** the entity id this relationship points to */
   abstract target_entity_id: EntityId;
}

/** base class for components representing the target of a relationship */
@Reflectable()
export abstract class RelationshipTargetBase extends Component {
   /** list of entity ids that have a relationship pointing to this entity */
   abstract source_entities: t<sparseset>;
}
