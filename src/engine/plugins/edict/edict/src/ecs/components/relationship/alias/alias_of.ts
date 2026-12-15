import type { str, t } from '@eldritch-engine/type-utils/guerrero/markers';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { entity_id_none, type EntityId } from '@eldritch-engine/ecs-core/types/entity';
import { RelationshipBase } from '@eldritch-engine/ecs-core/types/relationship';

/** relationship indicating an alias node points to a target command node */
@Reflectable()
export class ComponentAliasOf extends RelationshipBase {
   /** the entity id of the target command definition node */
   target_entity_id: EntityId = entity_id_none;

   /** the stable path to the target command node (used for initial resolution) */
   target_path!: t<str[]>;
}