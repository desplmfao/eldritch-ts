import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { str, t } from '@eldritch-engine/type-utils/guerrero/markers';

import { entity_id_none, type EntityId } from '@eldritch-engine/ecs-core/types/entity';
import { RelationshipBase } from '@eldritch-engine/ecs-core/types/relationship';

/** a transient component indicating a command string has been successfully matched to a command definition */
@Reflectable()
export class ComponentMatchedCommand extends RelationshipBase {
   /** the entity that initiated the command */
   sender_entity_id: EntityId = entity_id_none;

   /** the entity id of the command definition node */
   target_entity_id: EntityId = entity_id_none;

   /** the remaining part of the raw command string, expected to contain the arguments */
   remaining_args!: t<str[]>;
}